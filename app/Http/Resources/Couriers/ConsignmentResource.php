<?php

declare(strict_types=1);

namespace App\Http\Resources\Couriers;

use App\Models\CourierConsignment;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin CourierConsignment
 */
class ConsignmentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'order_id' => $this->order_id,
            'courier' => $this->courier->value,
            'courier_name' => $this->courier->label(),
            'consignment_id' => $this->consignment_id,
            'tracking_code' => $this->tracking_code,
            'tracking_url' => $this->tracking_url,
            'invoice' => $this->invoice,
            'status' => $this->status->value,
            'raw_status' => $this->raw_status,
            'is_final' => $this->status->isFinal(),
            'can_cancel' => ! $this->status->isFinal() && ! $this->status->isPickedUp(),
            'cod_amount_minor' => $this->cod_amount_minor,
            'cod_amount_formatted' => Money::format($this->cod_amount_minor),
            'delivery_charge_minor' => $this->delivery_charge_minor,
            'delivery_charge_formatted' => $this->delivery_charge_minor !== null ? Money::format($this->delivery_charge_minor) : null,
            'weight_grams' => $this->weight_grams,
            'delivery_type' => $this->delivery_type,
            'note' => $this->note,
            'error' => $this->error,
            'booked_via' => $this->booked_via,
            'booked_by' => $this->whenLoaded('bookedBy', fn () => $this->bookedBy ? ['id' => $this->bookedBy->id, 'name' => $this->bookedBy->name] : null),
            'booked_at' => $this->booked_at?->toIso8601String(),
            'delivered_at' => $this->delivered_at?->toIso8601String(),
            'cancelled_at' => $this->cancelled_at?->toIso8601String(),
            'last_synced_at' => $this->last_synced_at?->toIso8601String(),
            'events' => ConsignmentEventResource::collection($this->whenLoaded('events')),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
