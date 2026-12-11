<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Enums\StockMovementReason;
use App\Models\ProductVariant;
use App\Models\StockMovement;
use App\Models\StockWaitlist;
use App\Models\User;
use App\Services\Commerce\StockLedger;
use App\Support\Audit;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Manual stock adjustment for one or many variants (adjust-stock drawer, ± stepper, mobile).
 * mode "add": quantity is a delta (±); mode "set": quantity is the new on-hand total.
 */
final class AdjustStock
{
    /**
     * @param  array{reason: string, mode: string, note?: ?string, items: list<array{variant_id: string, quantity: int}>}  $data
     * @return array{movements: Collection<int, StockMovement>, units: int, variants: int, waitlisted: int}
     */
    public function handle(?User $actor, array $data): array
    {
        $reason = StockMovementReason::from($data['reason']);

        return DB::transaction(function () use ($actor, $data, $reason) {
            $ledger = StockLedger::as($actor);
            $movements = collect();
            $restocked = [];
            foreach ($data['items'] as $item) {
                $variant = ProductVariant::query()->findOrFail($item['variant_id']);
                $wasOut = $variant->available() <= 0;
                $m = $ledger->adjust($variant, (int) $item['quantity'], $data['mode'], $reason, $data['note'] ?? null);
                if ($m) {
                    $movements->push($m);
                    if ($wasOut && $m->delta > 0) {
                        $restocked[] = $variant->id;
                    }
                }
            }
            $waitlisted = $restocked === [] ? 0 : StockWaitlist::query()->whereIn('variant_id', $restocked)->whereNull('notified_at')->count();
            Audit::record('inventory.adjusted', 'stock', ['reason' => $reason->value, 'variants' => $movements->count(), 'units' => $movements->sum('delta')]);

            return ['movements' => $movements, 'units' => (int) $movements->sum('delta'), 'variants' => $movements->count(), 'waitlisted' => $waitlisted];
        });
    }
}
