<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Enums\MediaKind;
use App\Enums\StockMovementReason;
use App\Exceptions\DomainException;
use App\Jobs\Ai\EmbedProduct;
use App\Models\MediaAsset;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\ProductImage;
use App\Models\ProductVariant;
use App\Models\User;
use App\Services\Commerce\ProductRules;
use App\Services\Commerce\StockLedger;
use App\Support\Audit;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/**
 * Create or update a product with its full variant set and image list (shared by CreateProduct / UpdateProduct).
 * Variants without an id are created; existing variants missing from the payload are soft-deleted.
 * Stock edits on existing variants are logged as "correction" movements.
 */
final class SaveProduct
{
    private const array PRODUCT_FIELDS = [
        'name', 'name_en', 'description', 'sku', 'status', 'tags', 'option_names', 'cost_price_minor', 'min_price_minor',
        'ai_negotiation', 'hide_when_sold_out', 'low_stock_alert', 'low_stock_threshold', 'ai_facts', 'position',
    ];

    /**
     * @param  array<string, mixed>  $data  validated StoreProductRequest / UpdateProductRequest data
     */
    public function handle(?Product $product, ?User $actor, array $data): Product
    {
        $isNew = $product === null;
        $product ??= new Product;

        $saved = DB::transaction(function () use ($product, $actor, $data, $isNew) {
            $optionNames = array_values(array_map('trim', $data['option_names'] ?? $product->option_names));
            $variants = $data['variants'] ?? null;
            if ($variants === null && $isNew) {
                $variants = [[
                    'sku' => $data['sku'] ?? null,
                    'options' => [],
                    'price_minor' => (int) ($data['price_minor'] ?? 0),
                    'compare_at_price_minor' => $data['compare_at_price_minor'] ?? null,
                    'stock_qty' => (int) ($data['stock_qty'] ?? 0),
                ]];
            }
            if ($variants !== null) {
                $errors = ProductRules::validateVariants($optionNames, $variants);
                if ($variants === []) {
                    $errors['variants'][] = __('commerce.errors.at_least_one_variant');
                }
                if ($errors !== []) {
                    throw DomainException::make('VALIDATION_FAILED', __('commerce.errors.invalid_variants'), 422, $errors);
                }
            }

            $attrs = Arr::only($data, self::PRODUCT_FIELDS);
            $attrs['option_names'] = $optionNames;
            if (array_key_exists('category_id', $data)) {
                $category = $data['category_id'] ? ProductCategory::query()->whereKey($data['category_id'])->firstOrFail() : null;
                $attrs['category_id'] = $category?->id;
                $attrs['category'] = $category?->name;
            }
            $product->fill($attrs)->save();

            if ($variants !== null) {
                $this->syncVariants($product, $actor, $optionNames, $variants, $data);
            } elseif (isset($data['price_minor']) && ($default = $product->variants()->orderBy('position')->first())) {
                $default->update(['price_minor' => (int) $data['price_minor'], 'compare_at_price_minor' => $data['compare_at_price_minor'] ?? $default->compare_at_price_minor]);
            }
            if (array_key_exists('images', $data)) {
                $this->syncImages($product, $data['images'] ?? []);
            }

            Audit::record($isNew ? 'product.created' : 'product.updated', $product, ['name' => $product->name]);

            return $product;
        });

        if (class_exists(EmbedProduct::class)) {
            dispatch(new EmbedProduct($saved->id));
        }

        return $saved->refresh()->load(['variants' => fn ($q) => $q->orderBy('position'), 'images' => fn ($q) => $q->orderBy('position'), 'productCategory']);
    }

    /**
     * @param  list<string>  $optionNames
     * @param  array<array<string, mixed>>  $variants  request order (not necessarily a list)
     * @param  array<string, mixed>  $data
     */
    private function syncVariants(Product $product, ?User $actor, array $optionNames, array $variants, array $data): void
    {
        $existing = $product->variants()->get()->keyBy('id');
        $ledger = StockLedger::as($actor);
        $keep = [];
        foreach (array_values($variants) as $i => $v) {
            $options = array_intersect_key((array) ($v['options'] ?? []), array_flip($optionNames));
            $attrs = [
                'sku' => filled($v['sku'] ?? null) ? trim((string) $v['sku']) : null,
                'title' => ProductRules::variantTitle($optionNames, $options),
                'options' => (object) $options,
                'price_minor' => (int) ($v['price_minor'] ?? $data['price_minor'] ?? 0),
                'compare_at_price_minor' => $v['compare_at_price_minor'] ?? $data['compare_at_price_minor'] ?? null,
                'track_stock' => (bool) ($v['track_stock'] ?? true),
                'is_active' => (bool) ($v['is_active'] ?? true),
                'is_default' => $i === 0,
                'position' => $i,
            ];
            $stock = isset($v['stock_qty']) ? (int) $v['stock_qty'] : null;
            $variant = isset($v['id']) ? $existing->get($v['id']) : null;
            if (isset($v['id']) && $variant === null) {
                throw DomainException::make('VALIDATION_FAILED', __('commerce.errors.variant_not_found'), 422, ["variants.$i.id" => [__('commerce.errors.variant_not_found')]]);
            }
            $this->assertSkuFree($attrs['sku'], $variant?->id, $i);
            if ($variant) {
                $variant->update(array_merge($attrs, ['options' => $options]));
                if ($stock !== null && $stock !== $variant->stock_qty) {
                    $ledger->adjust($variant, $stock, 'set', StockMovementReason::Correction);
                }
            } else {
                $variant = $product->variants()->create(array_merge($attrs, ['options' => $options, 'stock_qty' => max(0, $stock ?? 0)]));
                $ledger->initial($variant, $variant->stock_qty);
            }
            $keep[] = $variant->id;
        }
        $product->variants()->whereNotIn('id', $keep)->get()->each->delete();
    }

    private function assertSkuFree(?string $sku, ?string $ignoreId, int $i): void
    {
        if ($sku === null) {
            return;
        }
        $taken = ProductVariant::query()->where('sku', $sku)->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))->exists();
        if ($taken) {
            throw DomainException::make('VALIDATION_FAILED', __('commerce.errors.sku_taken'), 422, ["variants.$i.sku" => [__('commerce.errors.sku_taken')]]);
        }
    }

    /**
     * @param  array<array<string, mixed>>  $images  [{id?|media_asset_id?|url?, alt?, variant_sku?}] in display order (not necessarily a list)
     */
    private function syncImages(Product $product, array $images): void
    {
        $existing = $product->images()->get()->keyBy('id');
        $variantsBySku = $product->variants()->whereNotNull('sku')->pluck('id', 'sku');
        $keep = [];
        foreach (array_values($images) as $pos => $img) {
            $variantId = isset($img['variant_sku']) ? ($variantsBySku[$img['variant_sku']] ?? null) : ($img['variant_id'] ?? null);
            if (isset($img['id']) && ($row = $existing->get($img['id']))) {
                $row->update(['position' => $pos, 'alt' => $img['alt'] ?? $row->alt, 'variant_id' => $variantId]);
                $keep[] = $row->id;

                continue;
            }
            $asset = isset($img['media_asset_id']) ? MediaAsset::query()->where('kind', MediaKind::Image)->whereKey($img['media_asset_id'])->first() : null;
            $url = $asset ? UploadProductImage::urlFor($asset) : ($img['url'] ?? null);
            if (! $url) {
                continue;
            }
            $keep[] = ProductImage::query()->create([
                'product_id' => $product->id, 'variant_id' => $variantId, 'media_asset_id' => $asset?->id,
                'url' => $url, 'alt' => $img['alt'] ?? null, 'position' => $pos,
            ])->id;
        }
        $product->images()->whereNotIn('id', $keep)->delete();
    }
}
