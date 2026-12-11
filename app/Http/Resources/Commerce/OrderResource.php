<?php

declare(strict_types=1);

namespace App\Http\Resources\Commerce;

use App\Models\Order;
use App\Services\Commerce\BdGeo;
use App\Services\Commerce\OrderRules;
use App\Support\Money;
use App\Support\Phone;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * COD order. Money in poisha (*_minor) + *_formatted. `items`, `events`, `delivery_zone`, `contact` appear when loaded;
 * list queries add `items_count` / `items_quantity` / `first_item_name`.
 *
 * @mixin Order
 */
class OrderResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $channel = $this->relationLoaded('conversation') && $this->conversation
            ? $this->conversation->channel_type
            : (in_array($this->source->value, ['messenger', 'instagram', 'whatsapp', 'comment'], true) ? $this->source->value : null);

        return [
            'id' => $this->id,
            'number' => (int) $this->number,
            'display_number' => '#'.$this->number,
            'status' => $this->status->value,
            'next_statuses' => OrderRules::next($this->status),
            'is_editable' => OrderRules::isEditable($this->status),
            'source' => $this->source->value,
            'channel' => $channel instanceof \BackedEnum ? $channel->value : $channel,
            'payment_method' => $this->payment_method->value,
            'payment_status' => $this->payment_status->value,
            'confirmation_method' => $this->confirmation_method,
            'customer' => [
                'contact_id' => $this->contact_id,
                'name' => $this->customer_name,
                'phone' => $this->customer_phone,
                'phone_local' => Phone::toLocal($this->customer_phone) ?? $this->customer_phone,
                'address' => $this->shipping_address,
                'district' => $this->district,
                'district_label' => BdGeo::districtLabel($this->district),
                'area' => $this->area,
                'area_label' => BdGeo::areaLabel($this->area),
            ],
            'conversation_id' => $this->conversation_id,
            'delivery_zone_id' => $this->delivery_zone_id,
            'delivery_zone' => $this->whenLoaded('deliveryZone', fn () => $this->deliveryZone ? [
                'id' => $this->deliveryZone->id, 'name' => $this->deliveryZone->name, 'kind' => $this->deliveryZone->kind->value,
                'min_days' => $this->deliveryZone->min_days, 'max_days' => $this->deliveryZone->max_days,
            ] : null),
            'subtotal_minor' => (int) $this->subtotal_minor,
            'delivery_charge_minor' => (int) $this->delivery_charge_minor,
            'discount_minor' => (int) $this->discount_minor,
            'total_minor' => (int) $this->total_minor,
            'total_formatted' => Money::format((int) $this->total_minor),
            'advance_paid_minor' => (int) $this->advance_paid_minor,
            'cod_amount_minor' => $this->payment_status->value === 'paid' ? 0 : max(0, (int) $this->total_minor - (int) $this->advance_paid_minor),
            'note' => $this->note,
            'internal_note' => $this->internal_note,
            'cancel_reason' => $this->cancel_reason,
            'created_by_type' => $this->created_by_type->value,
            'created_by' => $this->whenLoaded('createdBy', fn () => $this->createdBy ? ['id' => $this->createdBy->id, 'name' => $this->createdBy->name] : null),
            'items_count' => $this->when(isset($this->items_count), fn () => (int) $this->items_count),
            'items_quantity' => $this->when($this->resource->getAttribute('items_quantity') !== null, fn () => (int) $this->resource->getAttribute('items_quantity')),
            'first_item_name' => $this->when($this->resource->getAttribute('first_item_name') !== null, fn () => $this->resource->getAttribute('first_item_name')),
            'items' => OrderItemResource::collection($this->whenLoaded('items')),
            'events' => OrderEventResource::collection($this->whenLoaded('events', fn () => $this->events->sortBy('created_at')->values())),
            'confirmed_at' => $this->confirmed_at?->toIso8601String(),
            'packed_at' => $this->packed_at?->toIso8601String(),
            'shipped_at' => $this->shipped_at?->toIso8601String(),
            'delivered_at' => $this->delivered_at?->toIso8601String(),
            'cancelled_at' => $this->cancelled_at?->toIso8601String(),
            'returned_at' => $this->returned_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
