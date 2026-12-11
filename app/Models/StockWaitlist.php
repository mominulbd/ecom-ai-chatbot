<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A customer asked for a sold-out product/variant ("notify me when back in stock").
 * Written by the AI agent / inbox; read by inventory (demand banner, waitlist counts).
 */
class StockWaitlist extends BaseModel
{
    use BelongsToWorkspace;

    protected $table = 'stock_waitlist';

    protected function casts(): array
    {
        return ['quantity' => 'integer', 'notified_at' => 'datetime'];
    }

    /**
     * @return BelongsTo<Product, $this>
     */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /**
     * @return BelongsTo<ProductVariant, $this>
     */
    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'variant_id');
    }

    /**
     * @return BelongsTo<Contact, $this>
     */
    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }
}
