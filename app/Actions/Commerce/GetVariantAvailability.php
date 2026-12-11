<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Enums\ProductStatus;
use App\Models\ProductVariant;

/**
 * Live price + sellable stock of a variant (AI price/stock verifier, inbox product picker).
 * `available` is a large number for untracked variants and 0 for inactive variants / non-active products.
 */
final class GetVariantAvailability
{
    public const int UNTRACKED = 9999;

    /**
     * @return array{price_minor: int, available: int}
     */
    public function handle(ProductVariant $variant): array
    {
        $variant->loadMissing('product');
        $sellable = $variant->is_active && ! $variant->trashed() && $variant->product?->status === ProductStatus::Active;

        return [
            'price_minor' => (int) $variant->price_minor,
            'available' => ! $sellable ? 0 : ($variant->track_stock ? $variant->available() : self::UNTRACKED),
        ];
    }
}
