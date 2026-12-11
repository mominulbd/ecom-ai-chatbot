<?php

declare(strict_types=1);

namespace App\Http\Resources\Couriers;

use App\Models\CourierRate;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin CourierRate
 */
class CourierRateResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'courier' => $this->courier->value,
            'zone' => $this->zone->value,
            'charge_minor' => $this->charge_minor,
            'charge_formatted' => Money::format($this->charge_minor),
            'cod_fee_bps' => $this->cod_fee_bps,
            'pickup_note' => $this->pickup_note,
            'pickup_closed' => $this->pickup_closed,
            'synced_at' => $this->synced_at?->toIso8601String(),
        ];
    }
}
