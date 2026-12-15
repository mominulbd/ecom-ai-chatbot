<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin;

use App\Enums\ActorType;
use App\Models\EvalCase;
use App\Models\EvalSet;
use App\Models\User;
use App\Services\Evals\EvalCaseData;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;

/**
 * Add (or replace) eval cases from validated JSON (EvalCaseData shape). Recomputes the language mix. Audited.
 */
final class ImportEvalCases
{
    /**
     * @param  list<array<string, mixed>>  $cases
     */
    public function handle(EvalSet $set, array $cases, bool $replace = false, ?User $actor = null): int
    {
        return DB::transaction(function () use ($set, $cases, $replace, $actor): int {
            if ($replace) {
                // Results of old runs keep their history only through the run totals.
                EvalCase::query()->where('eval_set_id', $set->id)->delete();
            }

            $position = $replace ? 0 : (int) EvalCase::query()->where('eval_set_id', $set->id)->max('position') + 1;

            foreach ($cases as $case) {
                EvalCase::query()->create(['eval_set_id' => $set->id, ...EvalCaseData::attributes($case, $position++)]);
            }

            $set->refreshLanguageMix();

            if ($actor !== null) {
                Audit::record('eval.cases_imported', $set, ['set' => $set->name, 'count' => count($cases), 'replace' => $replace],
                    actor: ActorType::PlatformAdmin);
            }

            return count($cases);
        });
    }
}
