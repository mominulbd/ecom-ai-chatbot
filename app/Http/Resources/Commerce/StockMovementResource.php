<?php

declare(strict_types=1);

namespace App\Http\Resources\Commerce;

use App\Models\StockMovement;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin StockMovement
 */
class StockMovementResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'reason' => $this->reason->value,
            'delta' => (int) $this->delta,
            'reserved_delta' => (int) $this->reserved_delta,
            'on_hand_after' => (int) $this->on_hand_after,
            'reserved_after' => (int) $this->reserved_after,
            'note' => $this->note,
            'actor_type' => $this->actor_type->value,
            'actor_name' => $this->whenLoaded('actor', fn () => $this->actor?->name),
            'product_id' => $this->product_id,
            'product_name' => $this->whenLoaded('product', fn () => $this->product?->name),
            'variant_id' => $this->variant_id,
            'variant_title' => $this->whenLoaded('variant', fn () => $this->variant?->title),
            'order_id' => $this->order_id,
            'order_number' => $this->whenLoaded('order', fn () => $this->order?->number),
            'created_at' => $this->created_at->toIso8601String(),
        ];
    }
}
