<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\DeliveryZoneKind;
use App\Models\Concerns\BelongsToWorkspace;

/**
 * Delivery charge per zone (inside_dhaka / outside_dhaka / district override).
 */
class DeliveryZone extends BaseModel
{
    use BelongsToWorkspace;

    /** @var array<string, mixed> */
    protected $attributes = ['areas' => '[]'];

    protected function casts(): array
    {
        return [
            'kind' => DeliveryZoneKind::class,
            'charge_minor' => 'integer',
            'is_active' => 'boolean',
            'areas' => 'array',
            'per_kg_minor' => 'integer',
            'cod_fee_bps' => 'integer',
            'position' => 'integer',
            'min_days' => 'integer',
            'max_days' => 'integer',
        ];
    }
}
