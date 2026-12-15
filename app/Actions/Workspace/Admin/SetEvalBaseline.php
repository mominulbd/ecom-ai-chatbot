<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin;

use App\Enums\ActorType;
use App\Enums\EvalRunStatus;
use App\Exceptions\DomainException;
use App\Models\EvalRun;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;

/**
 * Mark a completed run as the set's production baseline (the "Prod" column the release gate compares against).
 */
final class SetEvalBaseline
{
    public function handle(EvalRun $run, User $actor, ?string $reason = null): EvalRun
    {
        if ($run->status !== EvalRunStatus::Completed) {
            throw DomainException::make('EVAL_RUN_NOT_COMPLETED', 'Only a completed run can become the baseline.', 422);
        }

        DB::transaction(function () use ($run): void {
            EvalRun::query()->where('eval_set_id', $run->eval_set_id)->where('is_baseline', true)->update(['is_baseline' => false]);
            $run->forceFill(['is_baseline' => true])->save();
        });

        Audit::record('eval.baseline_set', $run, [
            'set_id' => $run->eval_set_id,
            'provider' => $run->provider->value,
            'model' => $run->model,
            'prompt_version' => $run->prompt_version,
            'pass_rate' => $run->pass_rate,
        ], reason: $reason, actor: ActorType::PlatformAdmin);

        return $run;
    }
}
