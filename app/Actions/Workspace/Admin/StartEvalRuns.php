<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin;

use App\Enums\ActorType;
use App\Enums\AiProvider;
use App\Jobs\Evals\RunEvalJob;
use App\Models\EvalRun;
use App\Models\EvalSet;
use App\Models\User;
use App\Services\Evals\EvalRunner;
use App\Support\Audit;
use Illuminate\Support\Str;

/**
 * Queue one run per (set × provider/model) as a batch, so the models can be compared side by side. Audited
 * (runs spend real LLM money).
 */
final class StartEvalRuns
{
    public function __construct(private readonly EvalRunner $runner) {}

    /**
     * @param  iterable<EvalSet>  $sets
     * @param  list<array{provider: string, model?: string|null}>  $targets
     * @return list<EvalRun>
     */
    public function handle(User $actor, iterable $sets, array $targets, bool $useJudge = true, ?string $reason = null): array
    {
        $batch = (string) Str::uuid7();
        $runs = [];

        foreach ($sets as $set) {
            foreach ($targets as $target) {
                $runs[] = $this->runner->prepare($set, AiProvider::from($target['provider']), $target['model'] ?? null, $useJudge, $actor, $batch);
            }
        }

        Audit::record('eval.runs_started', 'eval_runs', [
            'batch_id' => $batch,
            'sets' => collect($runs)->pluck('eval_set_id')->unique()->values()->all(),
            'targets' => collect($runs)->map(fn (EvalRun $r): string => $r->provider->value.':'.$r->model)->unique()->values()->all(),
            'judge' => $useJudge,
        ], reason: $reason, actor: ActorType::PlatformAdmin);

        foreach ($runs as $run) {
            RunEvalJob::dispatch($run->id);
        }

        return $runs;
    }
}
