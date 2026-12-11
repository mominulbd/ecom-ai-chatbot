<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Models\Product;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;

/** Soft-deletes a product and its variants (order history keeps its snapshots). */
final class DeleteProduct
{
    public function handle(Product $product): void
    {
        DB::transaction(function () use ($product): void {
            $product->variants()->get()->each->delete();
            $product->delete();
            Audit::record('product.deleted', $product, ['name' => $product->name]);
        });
    }
}
