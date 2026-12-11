<?php

declare(strict_types=1);

namespace App\Http\Resources\Commerce;

use App\Models\ProductVariant;
use Illuminate\Http\Request;

/**
 * Variant row on the inventory screen: on hand / reserved / available, reorder level, days of cover,
 * stock status (in|low|out|untracked) and open waitlist count.
 *
 * @mixin ProductVariant
 */
class InventoryItemResource extends ProductVariantResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $available = $this->available();
        $reorder = (int) ($this->reorder_level ?? 5);
        $daily = ((int) ($this->sold_30d ?? 0)) / 30;
        $status = match (true) {
            ! $this->track_stock => 'untracked',
            $available <= 0 => 'out',
            $available <= $reorder => 'low',
            default => 'in',
        };

        return array_merge(parent::toArray($request), [
            'product_name' => $this->product?->name,
            'product_status' => $this->product?->status->value,
            'image_url' => $this->product?->images->first()?->url,
            'reorder_level' => $reorder,
            'waitlist_count' => (int) ($this->waitlist_count ?? 0),
            'sold_30d' => (int) ($this->sold_30d ?? 0),
            'days_of_cover' => $daily > 0 ? (int) floor($available / $daily) : null,
            'stock_status' => $status,
        ]);
    }
}
