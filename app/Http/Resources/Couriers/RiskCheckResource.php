<?php

declare(strict_types=1);

namespace App\Http\Resources\Couriers;

use App\Models\CustomerRiskCheck;
use App\Support\Phone;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Courier-history risk check (BDCourier) for the inbox / order risk cards.
 *
 * @mixin CustomerRiskCheck
 */
class RiskCheckResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'phone' => $this->phone,
            'phone_local' => Phone::toLocal($this->phone),
            'contact_id' => $this->contact_id,
            'provider' => $this->provider,
            'tier' => $this->tier->value,
            'tone' => $this->tier->tone(),
            'action' => $this->tier->action(),
            'success_rate' => $this->success_rate,
            'total_parcels' => $this->total_parcels,
            'delivered_parcels' => $this->delivered_parcels,
            'cancelled_parcels' => $this->cancelled_parcels,
            'returned_parcels' => $this->cancelled_parcels,
            'couriers' => array_map(fn (array $c) => [
                'courier' => $c['courier'],
                'name' => $c['name'] ?? $c['courier'],
                'total' => (int) $c['total'],
                'delivered' => (int) $c['delivered'],
                'cancelled' => (int) $c['cancelled'],
                'rate' => $c['rate'] ?? null,
            ], $this->couriers),
            'couriers_with_records' => count(array_filter($this->couriers ?? [], fn ($c) => (int) $c['total'] > 0)),
            'couriers_checked' => max(6, count($this->couriers ?? [])),
            'checked_at' => $this->checked_at->toIso8601String(),
            'expires_at' => $this->expires_at->toIso8601String(),
            'is_fresh' => $this->isFresh(),
        ];
    }
}
