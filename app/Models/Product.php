<?php

declare(strict_types=1);

namespace App\Models;

use App\Casts\Vector;
use App\Enums\ProductStatus;
use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\ProductFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Catalog product. `embedding` is a pgvector(1536) column (App\Casts\Vector).
 *
 * @property list<string> $option_names
 */
class Product extends BaseModel
{
    /** @use HasFactory<ProductFactory> */
    use BelongsToWorkspace, HasFactory, SoftDeletes;

    /** @var list<string> */
    protected $hidden = ['embedding'];

    /** @var array<string, mixed> */
    protected $attributes = [
        'tags' => '[]',
        'option_names' => '[]',
        'ai_facts' => '[]',
    ];

    protected function casts(): array
    {
        return [
            'status' => ProductStatus::class,
            'tags' => 'array',
            'option_names' => 'array',
            'embedding' => Vector::class,
            'ai_facts' => 'array',
            'cost_price_minor' => 'integer',
            'min_price_minor' => 'integer',
            'ai_negotiation' => 'boolean',
            'hide_when_sold_out' => 'boolean',
            'low_stock_alert' => 'boolean',
            'low_stock_threshold' => 'integer',
            'position' => 'integer',
        ];
    }

    /**
     * @return HasMany<ProductVariant, $this>
     */
    public function variants(): HasMany
    {
        return $this->hasMany(ProductVariant::class);
    }

    /**
     * @return HasMany<ProductImage, $this>
     */
    public function images(): HasMany
    {
        return $this->hasMany(ProductImage::class);
    }

    /**
     * @return HasOne<ProductVariant, $this>
     */
    public function defaultVariant(): HasOne
    {
        return $this->hasOne(ProductVariant::class)->where('is_default', true);
    }

    /**
     * @return BelongsTo<ProductCategory, $this>
     */
    public function productCategory(): BelongsTo
    {
        return $this->belongsTo(ProductCategory::class, 'category_id');
    }

    /**
     * @return HasMany<StockMovement, $this>
     */
    public function stockMovements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    /**
     * @return HasMany<StockWaitlist, $this>
     */
    public function waitlist(): HasMany
    {
        return $this->hasMany(StockWaitlist::class);
    }
}
