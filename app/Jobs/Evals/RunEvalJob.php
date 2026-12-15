<?php

declare(strict_types=1);

namespace App\Jobs\Evals;

use App\Enums\EvalRunStatus;
use App\Models\EvalRun;
use App\Services\Evals\EvalRunner;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

/**
 * Runs one eval run (queue 'ai'). Platform job: no workspace. Unique per run; a retry resumes where it stopped
 * (cases that already have a result are skipped).
 */
final class RunEvalJob implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $tries = 2;

    /** @var list<int> */
    public array $backoff = [30];

    public int $timeout = 3600;

    public int $uniqueFor = 3600;

    public function __construct(public string $runId)
    {
        $this->onQueue('ai');
    }

    public function uniqueId(): string
    {
        return $this->runId;
    }

    public function handle(EvalRunner $runner): void
    {
        $run = CurrentWorkspace::bypass(fn (): ?EvalRun => EvalRun::query()->find($this->runId));
        if ($run === null || $run->status === EvalRunStatus::Completed) {
            return;
        }

        $runner->run($run);
    }

    public function failed(?Throwable $e): void
    {
        CurrentWorkspace::bypass(fn () => EvalRun::query()->whereKey($this->runId)
            ->whereIn('status', [EvalRunStatus::Queued->value, EvalRunStatus::Running->value])
            ->update(['status' => EvalRunStatus::Failed->value, 'finished_at' => now(), 'error' => mb_substr((string) $e?->getMessage(), 0, 1000)]));
    }
}
