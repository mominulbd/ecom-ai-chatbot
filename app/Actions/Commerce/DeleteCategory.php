<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Models\Product;
use App\Models\ProductCategory;

final class DeleteCategory
{
    public function handle(ProductCategory $category): void
    {
        Product::query()->where('category_id', $category->id)->update(['category_id' => null, 'category' => null]);
        $category->delete();
    }
}
