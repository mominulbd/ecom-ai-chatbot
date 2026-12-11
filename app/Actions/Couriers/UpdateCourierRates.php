<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Models\CourierRate;
use Illuminate\Database\Eloquent\Collection;

/**
 * Manually entered / corrected rate card rows (0.5 kg): courier × zone → charge, COD fee, pickup note.
 */
final class UpdateCourierRates
{
    /**
     * @param  list<array{courier: string, zone: string, charge_minor: int, cod_fee_bps?: int|null, pickup_note?: string|null, pickup_closed?: bool|null}>  $rows
     * @return Collection<int, CourierRate>
     */
    public function handle(array $rows): Collection
    {
        foreach ($rows as $r) {
            CourierRate::query()->updateOrCreate(
                ['courier' => $r['courier'], 'zone' => $r['zone']],
                array_filter([
                    'charge_minor' => (int) $r['charge_minor'],
                    'cod_fee_bps' => $r['cod_fee_bps'] ?? null,
                    'pickup_note' => $r['pickup_note'] ?? null,
                    'pickup_closed' => $r['pickup_closed'] ?? null,
                ], fn ($v) => $v !== null),
            );
        }

        return CourierRate::query()->orderBy('courier')->get();
    }
}
