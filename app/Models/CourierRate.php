<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\CourierZone;
use App\Models\Concerns\BelongsToWorkspace;

/**
 * The workspace's own rate card per courier and zone (0.5 kg), synced from the courier API or entered.
 */
class CourierRate extends BaseModel
{
    use BelongsToWorkspace;

    protected function casts(): array
    {
        return [
            'courier' => CourierCode::class,
            'zone' => CourierZone::class,
            'charge_minor' => 'integer',
            'cod_fee_bps' => 'integer',
            'pickup_closed' => 'boolean',
            'synced_at' => 'datetime',
        ];
    }
}
