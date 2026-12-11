<?php

declare(strict_types=1);

namespace App\Http\Resources\Commerce;

use App\Models\ProductVariant;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ProductVariant
 */
class ProductVariantResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'product_id' => $this->product_id,
            'sku' => $this->sku,
            'title' => $this->title,
            'options' => (object) ($this->options ?? []),
            'price_minor' => (int) $this->price_minor,
            'price_formatted' => Money::format((int) $this->price_minor),
            'compare_at_price_minor' => $this->compare_at_price_minor,
            'stock_qty' => (int) $this->stock_qty,
            'reserved_qty' => (int) $this->reserved_qty,
            'available' => $this->available(),
            'track_stock' => (bool) $this->track_stock,
            'is_active' => (bool) $this->is_active,
            'is_default' => (bool) $this->is_default,
            'position' => (int) $this->position,
            'waitlist_count' => $this->when(isset($this->waitlist_count), fn () => (int) $this->waitlist_count),
            'product' => $this->whenLoaded('product', fn () => [
                'id' => $this->product->id,
                'name' => $this->product->name,
                'status' => $this->product->status->value,
                'image_url' => $this->product->relationLoaded('images') ? $this->product->images->sortBy('position')->first()?->url : null,
            ]),
        ];
    }
}
