<?php

declare(strict_types=1);

namespace App\Http\Resources\Commerce;

use App\Models\ProductCategory;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ProductCategory
 */
class ProductCategoryResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'name_en' => $this->name_en,
            'synonyms' => $this->synonyms ?? [],
            'position' => (int) $this->position,
            'products_count' => $this->whenCounted('products'),
        ];
    }
}
