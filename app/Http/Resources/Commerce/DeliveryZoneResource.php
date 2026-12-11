<?php

declare(strict_types=1);

namespace App\Http\Resources\Commerce;

use App\Models\DeliveryZone;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin DeliveryZone
 */
class DeliveryZoneResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'kind' => $this->kind->value,
            'district' => $this->district,
            'name' => $this->name,
            'description' => $this->description,
            'areas' => $this->areas ?? [],
            'charge_minor' => (int) $this->charge_minor,
            'charge_formatted' => Money::format((int) $this->charge_minor),
            'per_kg_minor' => (int) $this->per_kg_minor,
            'cod_fee_bps' => (int) $this->cod_fee_bps,
            'min_days' => $this->min_days,
            'max_days' => $this->max_days,
            'is_active' => (bool) $this->is_active,
            'position' => (int) $this->position,
        ];
    }
}
