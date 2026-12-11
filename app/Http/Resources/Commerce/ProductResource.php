<?php

declare(strict_types=1);

namespace App\Http\Resources\Commerce;

use App\Models\Product;
use App\Services\Commerce\ProductRules;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Product
 */
class ProductResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $variants = $this->relationLoaded('variants') ? $this->variants->sortBy('position')->values() : null;
        $active = $variants?->where('is_active', true);
        $min = $active && $active->isNotEmpty() ? (int) $active->min('price_minor') : ($variants?->min('price_minor') ?? null);
        $max = $active && $active->isNotEmpty() ? (int) $active->max('price_minor') : null;
        $compare = $variants?->firstWhere('price_minor', $min)?->compare_at_price_minor;
        $images = $this->relationLoaded('images') ? $this->images->sortBy('position')->values() : null;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'name_en' => $this->name_en,
            'description' => $this->description,
            'sku' => $this->sku ?? $variants?->first()?->sku,
            'status' => $this->status->value,
            'category_id' => $this->category_id,
            'category' => $this->category,
            'tags' => $this->tags ?? [],
            'option_names' => $this->option_names ?? [],
            'price_minor' => $min,
            'price_formatted' => $min !== null ? Money::format($min) : null,
            'price_max_minor' => $max,
            'compare_at_price_minor' => $compare,
            'compare_at_price_formatted' => $compare ? Money::format($compare) : null,
            'cost_price_minor' => $this->cost_price_minor,
            'min_price_minor' => $this->min_price_minor,
            'ai_negotiation' => (bool) $this->ai_negotiation,
            'hide_when_sold_out' => (bool) $this->hide_when_sold_out,
            'low_stock_alert' => (bool) $this->low_stock_alert,
            'low_stock_threshold' => $this->low_stock_threshold,
            'ai_facts' => $this->ai_facts ?? [],
            'image_url' => $images?->first()?->url,
            'images_count' => $images?->count(),
            'variant_count' => $variants?->count(),
            'stock' => $variants !== null ? ProductRules::stockState($this->resource) : null,
            'ai_readiness' => $variants !== null && $images !== null ? ProductRules::aiReadiness($this->resource) : null,
            'variants' => ProductVariantResource::collection($this->whenLoaded('variants', fn () => $variants)),
            'images' => ProductImageResource::collection($this->whenLoaded('images', fn () => $images)),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
