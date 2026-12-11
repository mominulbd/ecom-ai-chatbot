<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Models\CourierRoutingRule;
use App\Support\Audit;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Replace the ordered rule list (the editor saves the whole list; order = array order).
 * Existing rules keep their id + matched_count when their `id` is sent back.
 */
final class SaveRoutingRules
{
    /**
     * @param  list<array{id?: string|null, condition: string, params?: array<string, mixed>, action: string, courier?: string|null, backup_courier?: string|null, is_active?: bool}>  $rules
     * @return Collection<int, CourierRoutingRule>
     */
    public function handle(array $rules): Collection
    {
        DB::transaction(function () use ($rules) {
            $keep = [];
            $position = 0;
            foreach ($rules as $r) {
                $attrs = [
                    'position' => ++$position,
                    'condition' => $r['condition'],
                    'params' => $r['params'] ?? [],
                    'action' => $r['action'],
                    'courier' => $r['courier'] ?? null,
                    'backup_courier' => $r['backup_courier'] ?? null,
                    'is_active' => $r['is_active'] ?? true,
                ];
                $rule = ! empty($r['id']) ? CourierRoutingRule::query()->find($r['id']) : null;
                $rule ??= new CourierRoutingRule;
                $rule->fill($attrs)->save();
                $keep[] = $rule->id;
            }
            CourierRoutingRule::query()->whereNotIn('id', $keep)->delete();
        });
        Audit::record('couriers.routing_saved', null, ['count' => count($rules)]);

        return CourierRoutingRule::query()->orderBy('position')->get();
    }
}
