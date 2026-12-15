<?php

declare(strict_types=1);

namespace App\Services\Evals;

use App\Enums\AiProvider;
use App\Enums\EvalRunStatus;
use App\Enums\ModelTier;
use App\Models\EvalCase;
use App\Models\EvalResult;
use App\Models\EvalRun;
use App\Models\EvalSet;
use App\Models\User;
use App\Services\Ai\AiCallContext;
use App\Services\Ai\AiGateway;
use App\Services\Ai\Engine\AgentEngine;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Str;
use Throwable;

/**
 * Runs an eval set against one provider/model: production prompt (EvalPrompt), pinned provider + model,
 * rule checks (EvalScorer) and the optional LLM judge (EvalJudge, a different provider). Idempotent per case:
 * a retried run skips cases that already have a result.
 */
final class EvalRunner
{
    public function __construct(
        private readonly AiGateway $ai,
        private readonly EvalJudge $judge,
    ) {}

    /** Create a queued run (judge provider resolved now so the page can show it). */
    public function prepare(EvalSet $set, AiProvider $provider, ?string $model, bool $useJudge, ?User $actor = null, ?string $batchId = null, ?AiProvider $judgeProvider = null): EvalRun
    {
        $judge = $useJudge ? $this->judge->pickProvider($provider, $judgeProvider) : null;

        return EvalRun::query()->create([
            'eval_set_id' => $set->id,
            'batch_id' => $batchId,
            'provider' => $provider,
            'model' => filled($model) ? $model : $this->ai->modelFor($provider, ModelTier::Standard),
            'prompt_version' => EvalPrompt::version(),
            'status' => EvalRunStatus::Queued,
            'use_judge' => $useJudge,
            'judge_provider' => $judge,
            'judge_model' => $judge ? $this->judge->model($judge) : null,
            'total_cases' => $set->cases()->count(),
            'created_by' => $actor?->id,
        ]);
    }

    public function run(EvalRun $run, ?callable $progress = null): EvalRun
    {
        return CurrentWorkspace::bypass(function () use ($run, $progress): EvalRun {
            $run->forceFill(['status' => EvalRunStatus::Running, 'started_at' => $run->started_at ?? now(), 'error' => null])->save();

            try {
                $done = $run->results()->pluck('eval_case_id')->flip();
                $cases = EvalCase::query()->where('eval_set_id', $run->eval_set_id)->orderBy('position')->orderBy('created_at')->get();
                $run->forceFill(['total_cases' => $cases->count()])->save();

                foreach ($cases as $case) {
                    if (! $done->has($case->id)) {
                        $this->runCase($run, $case);
                    }
                    $this->aggregate($run);
                    if ($progress !== null) {
                        $progress($run, $case);
                    }
                }

                $this->aggregate($run);
                $run->forceFill(['status' => EvalRunStatus::Completed, 'finished_at' => now()])->save();
            } catch (Throwable $e) {
                report($e);
                $run->forceFill(['status' => EvalRunStatus::Failed, 'finished_at' => now(), 'error' => Str::limit($e->getMessage(), 1000)])->save();
            }

            return $run;
        });
    }

    public function runCase(EvalRun $run, EvalCase $case): EvalResult
    {
        $prompt = EvalPrompt::for($case);
        $row = ['output' => '', 'needs_human' => null, 'passed' => false, 'checks' => [], 'detected_language' => null];

        try {
            $result = $this->ai->structured(
                $prompt['messages'],
                fn ($schema): array => EvalPrompt::schema($schema),
                system: $prompt['system'],
                purpose: 'eval',
                context: new AiCallContext(provider: $run->provider, model: $run->model),
            );

            $out = (array) ($result->structured ?? []);
            $reply = AgentEngine::cleanReply((string) ($out['reply'] ?? $result->text), 'messenger');
            $needsHuman = array_key_exists('needs_human', $out) ? (bool) $out['needs_human'] : null;
            $score = EvalScorer::score($case, $reply, $needsHuman);

            $row = [
                'output' => $reply,
                'needs_human' => $needsHuman,
                'passed' => $score['passed'],
                'checks' => $score['checks'],
                'detected_language' => $score['detected_language'],
                'input_tokens' => $result->usage->inputTokens,
                'output_tokens' => $result->usage->outputTokens,
                'cost_usd_micros' => $result->costUsdMicros,
                'latency_ms' => $result->latencyMs,
                'error' => null,
            ];
        } catch (Throwable $e) {
            $row['error'] = Str::limit($e->getMessage(), 1000);
            $row['checks'] = ['model' => ['passed' => false, 'detail' => 'The model call failed.']];
        }

        if ($row['error'] === null && $run->use_judge && $run->judge_provider !== null && $run->judge_model !== null) {
            try {
                $grade = $this->judge->grade($case, $row['output'], $row['needs_human'], $run->judge_provider, $run->judge_model);
                $row += [
                    'judge_score' => $grade['score'],
                    'judge_scores' => $grade['scores'],
                    'judge_notes' => $grade['notes'],
                    'judge_cost_usd_micros' => $grade['cost_usd_micros'],
                ];
            } catch (Throwable $e) {
                $row['judge_notes'] = 'Judge unavailable: '.Str::limit($e->getMessage(), 300);
            }
        }

        return EvalResult::query()->updateOrCreate(['eval_run_id' => $run->id, 'eval_case_id' => $case->id], $row);
    }

    /** Recompute the run's totals from its results. */
    public function aggregate(EvalRun $run): void
    {
        $results = $run->results()->get(['passed', 'judge_score', 'checks', 'cost_usd_micros', 'judge_cost_usd_micros', 'input_tokens', 'output_tokens', 'latency_ms']);
        $count = $results->count();
        $passed = $results->where('passed', true)->count();
        $judged = $results->whereNotNull('judge_score');
        $latencies = $results->pluck('latency_ms')->filter(fn ($v): bool => $v !== null)->map(fn ($v): int => (int) $v)->sort()->values()->all();
        $latencies = array_values($latencies);

        $scores = [];
        foreach (['language', 'must_include', 'must_not_include', 'handoff'] as $check) {
            $applicable = $results->map(fn (EvalResult $r) => $r->checks[$check]['passed'] ?? null)->filter(fn ($v): bool => $v !== null);
            $scores[$check] = $applicable->isEmpty() ? null : round($applicable->filter()->count() / $applicable->count() * 100, 1);
        }

        $run->forceFill([
            'completed_cases' => $count,
            'passed_cases' => $passed,
            'pass_rate' => $count > 0 ? round($passed / $count * 100, 2) : null,
            'judge_score' => $judged->isEmpty() ? null : round((float) $judged->avg('judge_score'), 2),
            'scores' => $scores,
            'cost_usd_micros' => (int) $results->sum('cost_usd_micros'),
            'judge_cost_usd_micros' => (int) $results->sum('judge_cost_usd_micros'),
            'input_tokens' => (int) $results->sum('input_tokens'),
            'output_tokens' => (int) $results->sum('output_tokens'),
            'latency_p50_ms' => self::percentile($latencies, 50),
            'latency_p95_ms' => self::percentile($latencies, 95),
        ])->save();
    }

    /**
     * Nearest-rank percentile of a sorted list.
     *
     * @param  list<int>  $sorted
     */
    public static function percentile(array $sorted, int $p): ?int
    {
        if ($sorted === []) {
            return null;
        }

        $rank = (int) ceil($p / 100 * count($sorted));

        return $sorted[max(0, min(count($sorted) - 1, $rank - 1))];
    }
}
