<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Catalog category with AI synonyms (commerce).
 */
class ProductCategory extends BaseModel
{
    use BelongsToWorkspace;

    /** @var array<string, mixed> */
    protected $attributes = ['synonyms' => '[]'];

    protected function casts(): array
    {
        return ['synonyms' => 'array', 'position' => 'integer'];
    }

    /**
     * @return HasMany<Product, $this>
     */
    public function products(): HasMany
    {
        return $this->hasMany(Product::class, 'category_id');
    }
}
