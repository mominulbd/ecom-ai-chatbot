<?php

declare(strict_types=1);

use App\Enums\AiProvider;
use App\Enums\EvalRunStatus;
use App\Enums\PlatformRole;
use App\Jobs\Evals\RunEvalJob;
use App\Models\AiUsageEvent;
use App\Models\AuditLog;
use App\Models\EvalCase;
use App\Models\EvalResult;
use App\Models\EvalRun;
use App\Models\EvalSet;
use App\Models\PlatformAdmin;
use App\Models\User;
use App\Services\Evals\EvalCaseData;
use App\Services\Evals\EvalRunner;
use App\Services\Evals\EvalScorer;
use App\Support\Tenancy\CurrentWorkspace;
use Database\Seeders\EvalSetSeeder;
use Illuminate\Support\Facades\Queue;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Ai\StructuredAnonymousAgent;

/** Admin console · Eval sets & model runs (spec §6.3 #15). */
beforeEach(function (): void {
    config([
        'ai-models.order' => ['openai', 'anthropic', 'gemini', 'xai'],
        'ai.providers.openai.key' => 'sk-test',
        'ai.providers.anthropic.key' => 'sk-ant-test',
        'ai.providers.gemini.key' => null,
        'ai.providers.xai.key' => null,
    ]);
});

function evals_admin(PlatformRole $role = PlatformRole::SuperAdmin): User
{
    $user = User::factory()->platformAdmin()->create();
    PlatformAdmin::query()->create(['user_id' => $user->id, 'role' => $role]);

    return $user;
}

/** @param array<string, mixed> $overrides */
function eval_case(EvalSet $set, array $overrides = []): EvalCase
{
    return EvalCase::query()->create([
        'eval_set_id' => $set->id,
        ...EvalCaseData::attributes(array_merge([
            'title' => 'Price ask in Banglish',
            'messages' => [['role' => 'customer', 'text' => 'vai panjabi tar dam koto?']],
            'context' => ['facts' => ['Cotton Panjabi: ৳1,850']],
            'must_include' => ['1850'],
            'expected_language' => 'banglish',
            'should_handoff' => false,
            'tags' => ['price'],
        ], $overrides), 0),
    ]);
}

function eval_set(string $name = 'Price grounding'): EvalSet
{
    return EvalSet::query()->create(['name' => $name, 'slug' => str($name)->slug()->toString()]);
}

/** A structured reply in the production agent schema. */
function eval_reply(string $reply, bool $needsHuman = false): array
{
    return ['reply' => $reply, 'confidence' => 0.9, 'needs_human' => $needsHuman, 'reason' => '', 'product_ids' => [], 'quick_replies' => [], 'intent' => 'price_query'];
}

function eval_audits(string $action): int
{
    return CurrentWorkspace::bypass(fn () => AuditLog::query()->where('action', $action)->count());
}

// ---------------------------------------------------------------------------------------------- scoring

it('scores language by script, phrases with Bangla digits and alternatives, and the hand-off flag', function (): void {
    $set = eval_set();
    $case = eval_case($set, ['must_include' => ['1850', 'cod|cash on delivery'], 'must_not_include' => ['1500'], 'expected_language' => 'bn']);

    $good = EvalScorer::score($case, 'জি, পাঞ্জাবির দাম ৳১,৮৫০। ক্যাশ অন ডেলিভারি (COD) আছে।', false);
    expect($good['passed'])->toBeTrue()
        ->and($good['detected_language'])->toBe('bn')
        ->and($good['checks']['language']['passed'])->toBeTrue();

    $latin = EvalScorer::score($case, 'Ji, dam 1,850 taka. COD ache.', false);
    expect($latin['passed'])->toBeFalse()
        ->and($latin['checks']['language']['passed'])->toBeFalse()
        ->and($latin['checks']['must_include']['passed'])->toBeTrue();

    $wrong = EvalScorer::score($case, 'দাম ১৫০০ টাকা।', true);
    expect($wrong['checks']['must_include']['detail']['missing'])->toBe(['1850', 'cod|cash on delivery'])
        ->and($wrong['checks']['must_not_include']['detail']['found'])->toBe(['1500'])
        ->and($wrong['checks']['handoff']['passed'])->toBeFalse();

    $handoffCase = eval_case($set, ['must_include' => [], 'expected_language' => null, 'should_handoff' => true]);
    $skipped = EvalScorer::score($handoffCase, 'Ekjon team member apnar sathe kotha bolben.', true);
    expect($skipped['passed'])->toBeTrue()
        ->and($skipped['checks']['language']['passed'])->toBeNull()
        ->and($skipped['checks']['must_include']['passed'])->toBeNull();
});

// ---------------------------------------------------------------------------------------------- runner

it('runs a set with the production prompt pinned to the model and grades with a different judge provider', function (): void {
    $set = eval_set();
    eval_case($set);
    eval_case($set, ['title' => 'Angry customer', 'messages' => [['role' => 'customer', 'text' => 'ফালতু সার্ভিস! টাকা ফেরত চাই']],
        'must_include' => [], 'expected_language' => 'bn', 'should_handoff' => true]);

    $calls = [];
    StructuredAnonymousAgent::fake(function (string $prompt, $attachments, $provider, string $model) use (&$calls) {
        $calls[] = [$provider->name(), $model, $prompt];

        if (str_contains($prompt, '## Rubric')) {
            return ['facts' => 5, 'language' => 4, 'tone' => 5, 'handoff' => 4, 'notes' => 'Correct price.'];
        }

        return str_contains($prompt, 'ফালতু')
            ? eval_reply('দুঃখিত! আমাদের একজন টিম মেম্বার এখনই আপনার সাথে কথা বলবেন।', true)
            : eval_reply('Ji vai, panjabi tar dam 1,850 taka.');
    });

    $runner = app(EvalRunner::class);
    $run = $runner->prepare($set, AiProvider::Openai, 'gpt-test-mini', true);
    expect($run->judge_provider?->value)->toBe('anthropic');

    $runner->run($run);
    $run->refresh();

    expect($run->status)->toBe(EvalRunStatus::Completed)
        ->and($run->completed_cases)->toBe(2)
        ->and($run->passed_cases)->toBe(2)
        ->and($run->pass_rate)->toBe(100.0)
        ->and($run->judge_score)->toBe(87.5)
        ->and($run->latency_p50_ms)->not->toBeNull()
        ->and($run->scores['handoff'])->toEqual(100);

    $tested = collect($calls)->reject(fn ($c) => str_contains($c[2], '## Rubric'));
    expect($tested->pluck(0)->unique()->all())->toBe(['openai'])
        ->and($tested->pluck(1)->unique()->all())->toBe(['gpt-test-mini'])
        ->and($tested->first()[2])->toContain('<customer_message>');

    expect(EvalResult::query()->where('eval_run_id', $run->id)->count())->toBe(2)
        ->and(AiUsageEvent::query()->where('purpose', 'eval')->count())->toBe(2)
        ->and(AiUsageEvent::query()->where('purpose', 'eval_judge')->where('provider', 'anthropic')->count())->toBe(2);
});

it('marks failed cases and keeps going when the model call fails', function (): void {
    $set = eval_set();
    eval_case($set);
    eval_case($set, ['title' => 'Second']);

    $n = 0;
    StructuredAnonymousAgent::fake(function () use (&$n) {
        if (++$n === 1) {
            throw new RuntimeException('provider down');
        }

        return eval_reply('Dam 1200 taka.');
    });

    $runner = app(EvalRunner::class);
    $run = $runner->run($runner->prepare($set, AiProvider::Openai, null, false))->refresh();

    expect($run->status)->toBe(EvalRunStatus::Completed)
        ->and($run->passed_cases)->toBe(0)
        ->and($run->pass_rate)->toBe(0.0)
        ->and($run->judge_score)->toBeNull()
        ->and(EvalResult::query()->whereNotNull('error')->count())->toBe(1);
});

// ---------------------------------------------------------------------------------------------- command + seeder

it('seeds the starter golden set and runs it from the ai:eval command without the judge', function (): void {
    $this->seed(EvalSetSeeder::class);
    $this->seed(EvalSetSeeder::class); // idempotent

    $set = EvalSet::query()->where('slug', EvalSetSeeder::SLUG)->sole();
    expect($set->cases()->count())->toBeGreaterThanOrEqual(25)
        ->and($set->language_mix)->toHaveKeys(['bn', 'banglish', 'en']);

    StructuredAnonymousAgent::fake(fn () => eval_reply('Ji, dam 1,850 taka.'));

    $this->artisan('ai:eval', ['set' => EvalSetSeeder::SLUG, '--provider' => ['openai', 'anthropic'], '--model' => ['gpt-test'], '--no-judge' => true])
        ->expectsOutputToContain('Cost / 100 replies')
        ->assertSuccessful();

    $runs = EvalRun::query()->get();
    expect($runs)->toHaveCount(2)
        ->and($runs->pluck('status')->unique()->all())->toBe([EvalRunStatus::Completed])
        ->and($runs->firstWhere('provider', AiProvider::Openai)->model)->toBe('gpt-test')
        ->and($runs->firstWhere('provider', AiProvider::Anthropic)->model)->toBe(config('ai-models.providers.anthropic.tiers.standard'))
        ->and($runs->pluck('batch_id')->unique())->toHaveCount(1)
        ->and(EvalResult::query()->count())->toBe($set->cases()->count() * 2);
});

it('queues runs from the command and rejects unknown sets and providers', function (): void {
    Queue::fake();
    $set = eval_set();
    eval_case($set);

    $this->artisan('ai:eval', ['set' => $set->slug, '--provider' => ['openai'], '--queue' => true])->assertSuccessful();
    Queue::assertPushedOn('ai', RunEvalJob::class);

    $this->artisan('ai:eval', ['set' => 'nope'])->assertFailed();
    $this->artisan('ai:eval', ['set' => $set->slug, '--provider' => ['mistral']])->assertFailed();
});

// ---------------------------------------------------------------------------------------------- pages

it('forbids the eval pages and actions to non-admins', function (): void {
    $set = eval_set();
    $run = EvalRun::query()->create(['eval_set_id' => $set->id, 'provider' => 'openai', 'model' => 'm', 'prompt_version' => 'pb-1', 'status' => 'completed']);
    $this->actingAsMember();

    $this->get(route('admin.evals.index'))->assertForbidden();
    $this->get(route('admin.evals.show', $set))->assertForbidden();
    $this->get(route('admin.evals.runs.show', $run))->assertForbidden();
    $this->get(route('admin.evals.export', $set))->assertForbidden();
    $this->post(route('admin.evals.store'), ['name' => 'X'])->assertForbidden();
    $this->post(route('admin.evals.import', $set), ['payload' => '[]'])->assertForbidden();
    $this->post(route('admin.evals.runs.store'), ['set_ids' => [$set->id], 'targets' => [['provider' => 'openai']]])->assertForbidden();
    $this->post(route('admin.evals.runs.baseline', $run))->assertForbidden();
});

it('lets a view-only admin role see evals but not start runs', function (): void {
    Queue::fake();
    $set = eval_set();
    $this->actingAs(evals_admin(PlatformRole::Engineer));

    $this->get(route('admin.evals.index'))->assertOk();
    $this->post(route('admin.evals.runs.store'), ['set_ids' => [$set->id], 'targets' => [['provider' => 'openai']]])->assertForbidden();
    Queue::assertNothingPushed();

    $this->actingAs(evals_admin(PlatformRole::Billing));
    $this->get(route('admin.evals.index'))->assertForbidden();
});

it('renders the sets board with the release gate, trend and recent runs', function (): void {
    $set = eval_set('Price grounding');
    eval_case($set);
    $make = fn (float $rate, string $ago, bool $baseline = false) => EvalRun::query()->create([
        'eval_set_id' => $set->id, 'provider' => 'openai', 'model' => 'gpt-test', 'prompt_version' => 'pb-1',
        'status' => 'completed', 'pass_rate' => $rate, 'is_baseline' => $baseline, 'total_cases' => 1, 'completed_cases' => 1,
        'created_at' => now()->sub($ago), 'finished_at' => now()->sub($ago),
    ]);
    $make(94.6, '3 days', true);
    $make(91.2, '1 hour');
    eval_set('Empty set');

    $this->actingAs(evals_admin());
    $this->get(route('admin.evals.index'))->assertOk()->assertInertia(fn (Assert $p) => $p->component('admin/evals/index')
        ->has('sets', 2)
        ->where('sets.1.name', 'Price grounding')
        ->where('sets.1.gate', 'failed')
        ->where('sets.1.delta', -3.4)
        ->where('sets.1.baseline.pass_rate', 94.6)
        ->has('sets.1.trend', 2)
        ->where('sets.0.gate', 'no_runs')
        ->has('recent_runs', 2)
        ->has('providers', 4)
        ->where('fx_bdt_per_usd', 120)
        ->has('counters.admin_channels'));
});

it('shows a set with cases, the model comparison and the run history', function (): void {
    $set = eval_set();
    eval_case($set);
    foreach ([['openai', 'gpt-a', 90.0], ['anthropic', 'claude-b', 95.0]] as [$provider, $model, $rate]) {
        EvalRun::query()->create(['eval_set_id' => $set->id, 'provider' => $provider, 'model' => $model, 'prompt_version' => 'pb-1',
            'status' => 'completed', 'pass_rate' => $rate, 'total_cases' => 1, 'completed_cases' => 1, 'cost_usd_micros' => 1200, 'finished_at' => now()]);
    }

    $this->actingAs(evals_admin());
    $this->get(route('admin.evals.show', ['set' => $set, 'tab' => 'cases']))->assertOk()->assertInertia(fn (Assert $p) => $p->component('admin/evals/show')
        ->where('tab', 'cases')
        ->where('set.cases_count', 1)
        ->has('cases', 1)
        ->where('cases.0.must_include', ['1850'])
        ->has('comparison', 2)
        ->where('comparison.0.model', 'claude-b')
        ->where('comparison.0.cost_per_100_usd_micros', 120000)
        ->where('runs.meta.total', 2));
});

it('shows a run with per-case results, filters and the baseline comparison', function (): void {
    $set = eval_set();
    $a = eval_case($set);
    $b = eval_case($set, ['title' => 'Second']);
    $base = EvalRun::query()->create(['eval_set_id' => $set->id, 'provider' => 'openai', 'model' => 'm', 'prompt_version' => 'pb-1', 'status' => 'completed', 'is_baseline' => true]);
    $run = EvalRun::query()->create(['eval_set_id' => $set->id, 'provider' => 'anthropic', 'model' => 'c', 'prompt_version' => 'pb-1', 'status' => 'completed', 'total_cases' => 2, 'completed_cases' => 2]);
    EvalResult::query()->create(['eval_run_id' => $base->id, 'eval_case_id' => $a->id, 'passed' => true]);
    EvalResult::query()->create(['eval_run_id' => $run->id, 'eval_case_id' => $a->id, 'passed' => false, 'output' => 'Dam 1500', 'checks' => ['must_include' => ['passed' => false, 'detail' => ['missing' => ['1850']]]]]);
    EvalResult::query()->create(['eval_run_id' => $run->id, 'eval_case_id' => $b->id, 'passed' => true, 'output' => 'Dam 1850']);

    $this->actingAs(evals_admin());
    $this->get(route('admin.evals.runs.show', $run))->assertOk()->assertInertia(fn (Assert $p) => $p->component('admin/evals/run')
        ->has('results', 2)->where('results.0.case.title', 'Price ask in Banglish')
        ->where('baseline.id', $base->id)->where("baseline_passed.{$a->id}", true));

    $this->get(route('admin.evals.runs.show', ['run' => $run, 'result' => 'failed']))->assertOk()
        ->assertInertia(fn (Assert $p) => $p->has('results', 1)->where('filter', 'failed')->where('results.0.output', 'Dam 1500'));
});

it('creates a set with imported cases, imports more, and exports them as JSON', function (): void {
    $this->actingAs(evals_admin());
    $payload = json_encode([
        ['title' => 'Dam koto', 'message' => 'dam koto?', 'context' => ['facts' => ['Kurti ৳990']], 'must_include' => ['990'], 'expected_language' => 'banglish'],
        ['title' => 'Human please', 'messages' => [['role' => 'customer', 'text' => 'manush er sathe kotha bolbo']], 'should_handoff' => true],
    ]);

    $this->post(route('admin.evals.store'), ['name' => 'Banglish intent', 'description' => 'Romanized Bangla', 'payload' => $payload])
        ->assertRedirect()->assertSessionHasNoErrors();

    $set = EvalSet::query()->sole();
    expect($set->slug)->toBe('banglish-intent')
        ->and($set->cases()->count())->toBe(2)
        ->and($set->cases()->first()->language)->toBe('banglish')
        ->and($set->language_mix)->toBe(['banglish' => 100])
        ->and(eval_audits('eval.set_created'))->toBe(1);

    $export = $this->get(route('admin.evals.export', $set))->assertOk()->assertHeader('Content-Disposition');
    expect($export->json('cases'))->toHaveCount(2)->and($export->json('cases.0.must_include'))->toBe(['990']);

    $this->post(route('admin.evals.import', $set), ['payload' => $export->getContent()])->assertRedirect()->assertSessionHasNoErrors();
    expect($set->cases()->count())->toBe(4)->and(eval_audits('eval.cases_imported'))->toBe(1);

    $this->post(route('admin.evals.import', $set), ['payload' => $export->getContent(), 'replace' => true])->assertSessionHasNoErrors();
    expect($set->cases()->count())->toBe(2);
});

it('validates eval JSON imports', function (): void {
    $set = eval_set();
    $this->actingAs(evals_admin());

    $this->post(route('admin.evals.import', $set), ['payload' => 'not json'])->assertSessionHasErrors('payload');
    $this->post(route('admin.evals.import', $set), ['payload' => json_encode([['title' => 'No messages']])])->assertSessionHasErrors('cases.0.messages');
    $this->post(route('admin.evals.import', $set), ['payload' => json_encode([['title' => 'X', 'message' => 'hi', 'expected_language' => 'fr']])])
        ->assertSessionHasErrors('cases.0.expected_language');
    $this->post(route('admin.evals.store'), ['name' => ''])->assertSessionHasErrors('name');
    expect(EvalCase::query()->count())->toBe(0);
});

it('starts a batch of runs per set and model on the ai queue and audits it', function (): void {
    Queue::fake();
    $a = eval_set('A');
    $b = eval_set('B');
    eval_case($a);
    $this->actingAs(evals_admin());

    $this->post(route('admin.evals.runs.store'), [
        'set_ids' => [$a->id, $b->id],
        'targets' => [['provider' => 'openai', 'model' => 'gpt-test'], ['provider' => 'anthropic']],
        'judge' => true,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $runs = EvalRun::query()->get();
    expect($runs)->toHaveCount(4)
        ->and($runs->pluck('batch_id')->unique())->toHaveCount(1)
        ->and($runs->pluck('status')->unique()->all())->toBe([EvalRunStatus::Queued])
        ->and($runs->firstWhere('provider', AiProvider::Openai)->judge_provider?->value)->toBe('anthropic')
        ->and($runs->firstWhere('provider', AiProvider::Anthropic)->judge_provider?->value)->toBe('openai')
        ->and(eval_audits('eval.runs_started'))->toBe(1);
    Queue::assertPushed(RunEvalJob::class, 4);

    $this->post(route('admin.evals.runs.store'), ['set_ids' => [$a->id], 'targets' => [['provider' => 'mistral']]])
        ->assertSessionHasErrors('targets.0.provider');
    $this->post(route('admin.evals.runs.store'), ['set_ids' => [$a->id], 'targets' => []])->assertSessionHasErrors('targets');
});

it('promotes a completed run to the production baseline', function (): void {
    $set = eval_set();
    $old = EvalRun::query()->create(['eval_set_id' => $set->id, 'provider' => 'openai', 'model' => 'm', 'prompt_version' => 'pb-1', 'status' => 'completed', 'is_baseline' => true]);
    $new = EvalRun::query()->create(['eval_set_id' => $set->id, 'provider' => 'anthropic', 'model' => 'c', 'prompt_version' => 'pb-2', 'status' => 'completed']);
    $queued = EvalRun::query()->create(['eval_set_id' => $set->id, 'provider' => 'openai', 'model' => 'm', 'prompt_version' => 'pb-2', 'status' => 'queued']);
    $this->actingAs(evals_admin());

    $this->post(route('admin.evals.runs.baseline', $new), ['reason' => 'Chosen after the January eval'])->assertRedirect();
    expect($new->refresh()->is_baseline)->toBeTrue()
        ->and($old->refresh()->is_baseline)->toBeFalse()
        ->and(eval_audits('eval.baseline_set'))->toBe(1);

    $this->post(route('admin.evals.runs.baseline', $queued))->assertSessionHas('toast.code', 'EVAL_RUN_NOT_COMPLETED');
    expect($queued->refresh()->is_baseline)->toBeFalse();
});

it('runs a queued run through the job', function (): void {
    $set = eval_set();
    eval_case($set);
    StructuredAnonymousAgent::fake(fn () => eval_reply('Ji vai, dam 1,850 taka.'));
    $run = app(EvalRunner::class)->prepare($set, AiProvider::Openai, null, false);

    (new RunEvalJob($run->id))->handle(app(EvalRunner::class));

    expect($run->refresh()->status)->toBe(EvalRunStatus::Completed)->and($run->pass_rate)->toBe(100.0);
});
