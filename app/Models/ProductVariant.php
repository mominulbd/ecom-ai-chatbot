<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\ProductVariantFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Sellable variant. Money in poisha (`price_minor`).
 */
class ProductVariant extends BaseModel
{
    /** @use HasFactory<ProductVariantFactory> */
    use BelongsToWorkspace, HasFactory, SoftDeletes;

    /** @var array<string, mixed> */
    protected $attributes = [
        'options' => '{}',
    ];

    protected function casts(): array
    {
        return [
            'options' => 'array',
            'price_minor' => 'integer',
            'compare_at_price_minor' => 'integer',
            'stock_qty' => 'integer',
            'track_stock' => 'boolean',
            'is_default' => 'boolean',
            'position' => 'integer',
            'reserved_qty' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    /**
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /**
     * @return HasMany<ProductImage, $this>
     */
    public function images(): HasMany
    {
        return $this->hasMany(ProductImage::class, 'variant_id');
    }

    public function inStock(int $quantity = 1): bool
    {
        return ! $this->track_stock || $this->available() >= $quantity;
    }

    /** Sellable units: on hand minus reserved (never negative). */
    public function available(): int
    {
        return max(0, (int) $this->stock_qty - (int) $this->reserved_qty);
    }

    /**
     * @return HasMany<StockMovement, $this>
     */
    public function stockMovements(): HasMany
    {
        return $this->hasMany(StockMovement::class, 'variant_id');
    }

    /**
     * @return HasMany<StockWaitlist, $this>
     */
    public function waitlist(): HasMany
    {
        return $this->hasMany(StockWaitlist::class, 'variant_id');
    }
}
