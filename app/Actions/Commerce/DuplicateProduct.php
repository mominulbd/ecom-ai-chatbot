<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Enums\ProductStatus;
use App\Models\Product;
use App\Models\User;

/** Copies a product as a draft (variants without SKU and stock, same images). */
final class DuplicateProduct
{
    public function __construct(private SaveProduct $save) {}

    public function handle(Product $product, ?User $actor): Product
    {
        $product->loadMissing(['variants', 'images']);

        return $this->save->handle(null, $actor, [
            'name' => $product->name.' (কপি)',
            'name_en' => $product->name_en ? $product->name_en.' (copy)' : null,
            'description' => $product->description,
            'category_id' => $product->category_id,
            'status' => ProductStatus::Draft->value,
            'tags' => $product->tags,
            'option_names' => $product->option_names,
            'cost_price_minor' => $product->cost_price_minor,
            'min_price_minor' => $product->min_price_minor,
            'ai_negotiation' => $product->ai_negotiation,
            'ai_facts' => $product->ai_facts,
            'variants' => $product->variants->sortBy('position')->map(fn ($v) => [
                'options' => (array) $v->options, 'price_minor' => $v->price_minor,
                'compare_at_price_minor' => $v->compare_at_price_minor, 'stock_qty' => 0, 'track_stock' => $v->track_stock,
            ])->values()->all(),
            'images' => $product->images->sortBy('position')->map(fn ($i) => ['url' => $i->url, 'alt' => $i->alt])->values()->all(),
        ]);
    }
}
