<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Enums\AiProvider;
use App\Jobs\Evals\RunEvalJob;
use App\Models\EvalRun;
use App\Models\EvalSet;
use App\Services\Ai\AiCallContext;
use App\Services\Ai\AiGateway;
use App\Services\Evals\EvalRunner;
use App\Support\Platform\PlatformSetting;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

/**
 * Run an eval set against one or more models (plan decision D10: pick the default LLM from a Bangla/Banglish eval).
 *
 *     php artisan ai:eval starter-golden-set                                   # every configured provider, standard tier
 *     php artisan ai:eval starter-golden-set --provider=openai --provider=anthropic --model=gpt-6-luna --model=claude-haiku-5-5
 *     php artisan ai:eval starter-golden-set --provider=gemini --no-judge --queue
 *
 * --model values pair with --provider by position; a provider without a model uses its standard-tier model.
 */
class AiEval extends Command
{
    protected $signature = 'ai:eval
        {set : Eval set id, slug or exact name}
        {--provider=* : Provider(s) to test (openai, anthropic, gemini, xai); default: all configured}
        {--model=* : Model id per provider, in the same order}
        {--judge= : Judge provider (default: the first configured provider that is not under test)}
        {--no-judge : Skip the LLM judge (rule checks only)}
        {--queue : Dispatch to the ai queue instead of running here}';

    protected $description = 'Run an eval set against AI providers/models and compare pass rate, judge score, cost and latency';

    public function handle(EvalRunner $runner, AiGateway $ai): int
    {
        return CurrentWorkspace::bypass(function () use ($runner, $ai): int {
            $key = (string) $this->argument('set');
            $set = EvalSet::query()
                ->when(Str::isUuid($key), fn ($q) => $q->whereKey($key), fn ($q) => $q->where('slug', $key)->orWhere('name', $key))
                ->first();

            if ($set === null) {
                $this->error("Eval set \"{$key}\" not found.");

                return self::FAILURE;
            }

            $providers = (array) $this->option('provider');
            $models = array_values((array) $this->option('model'));
            if ($providers === []) {
                $providers = array_map(fn (AiProvider $p): string => $p->value, $ai->textProviders(new AiCallContext));
            }
            if ($providers === []) {
                $this->error('No AI provider has an API key configured.');

                return self::FAILURE;
            }

            $invalid = array_diff($providers, AiProvider::values());
            if ($invalid !== []) {
                $this->error('Unknown provider(s): '.implode(', ', $invalid).'. Use: '.implode(', ', AiProvider::values()));

                return self::FAILURE;
            }

            $judge = $this->option('judge') ? AiProvider::tryFrom((string) $this->option('judge')) : null;
            $useJudge = ! $this->option('no-judge');
            $batch = (string) Str::uuid7();
            $runs = [];

            foreach (array_values($providers) as $i => $provider) {
                $run = $runner->prepare($set, AiProvider::from($provider), $models[$i] ?? null, $useJudge, null, $batch, $judge);
                $runs[] = $run;

                if ($this->option('queue')) {
                    RunEvalJob::dispatch($run->id);
                    $this->line("Queued {$run->reference()} · {$run->provider->value} · {$run->model}");

                    continue;
                }

                $this->info("Running {$set->name} on {$run->provider->value} · {$run->model} ({$run->total_cases} cases, prompt {$run->prompt_version})");
                $bar = $this->output->createProgressBar(max(1, $run->total_cases));
                $runner->run($run, fn () => $bar->advance());
                $bar->finish();
                $this->newLine();
            }

            if (! $this->option('queue')) {
                $this->summary($runs);
            }

            return self::SUCCESS;
        });
    }

    /**
     * @param  list<EvalRun>  $runs
     */
    private function summary(array $runs): void
    {
        $fx = (float) PlatformSetting::get('fx.bdt_per_usd', 120.0);

        $this->table(
            ['Run', 'Provider', 'Model', 'Status', 'Pass', 'Judge', 'Cost / 100 replies', 'p50 / p95'],
            array_map(function (EvalRun $r) use ($fx): array {
                $r->refresh();
                $per100 = $r->costPer100UsdMicros();

                return [
                    $r->reference(),
                    $r->provider->value,
                    $r->model,
                    $r->status->value,
                    $r->pass_rate === null ? '—' : sprintf('%.1f%% (%d/%d)', $r->pass_rate, $r->passed_cases, $r->completed_cases),
                    $r->judge_score === null ? '—' : sprintf('%.1f', $r->judge_score),
                    $per100 === null ? '—' : sprintf('৳%.2f ($%.4f)', $per100 / 1_000_000 * $fx, $per100 / 1_000_000),
                    $r->latency_p50_ms === null ? '—' : "{$r->latency_p50_ms} / {$r->latency_p95_ms} ms",
                ];
            }, $runs),
        );
    }
}
