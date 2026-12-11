<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Models\Product;
use App\Models\ProductCategory;

final class SaveCategory
{
    /**
     * @param  array{name: string, name_en?: ?string, synonyms?: list<string>|null, position?: int|null}  $data
     */
    public function handle(?ProductCategory $category, array $data): ProductCategory
    {
        $category ??= new ProductCategory(['position' => (int) ProductCategory::query()->max('position') + 1]);
        $old = $category->exists ? $category->name : null;
        $category->fill([
            'name' => trim($data['name']),
            'name_en' => $data['name_en'] ?? $category->name_en,
            'synonyms' => array_values(array_unique(array_filter(array_map('trim', $data['synonyms'] ?? $category->synonyms ?? [])))),
            'position' => $data['position'] ?? $category->position,
        ])->save();
        if ($old !== null && $old !== $category->name) {
            Product::query()->where('category_id', $category->id)->update(['category' => $category->name]);
        }

        return $category;
    }
}
