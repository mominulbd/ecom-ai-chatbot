<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

use App\Casts\Vector;
use App\Enums\ProductStatus;
use App\Models\Product;
use App\Models\ProductVariant;
use Illuminate\Support\Collection;
use Throwable;

/**
 * Catalog lookups for the agent tools. Product search goes through COMMERCE's App\Actions\Commerce\SearchProducts
 * (keyword + pgvector) when it exists; variant price/availability through GetVariantAvailability. A local hybrid
 * search (trigram + ILIKE + vector) is the fallback.
 *
 * Money stays in poisha (`*_minor`) here; the tools convert it to taka for the model.
 */
final class ProductCatalog
{
    private const SEARCH_ACTION = 'App\\Actions\\Commerce\\SearchProducts';

    private const AVAILABILITY_ACTION = 'App\\Actions\\Commerce\\GetVariantAvailability';

    /**
     * @param  array{vector: list<float>, model: string}|null  $embedding
     * @return list<array<string, mixed>> product infos (see info())
     */
    public static function search(string $query, int $limit = 5, ?array $embedding = null, ?int $minPriceMinor = null, ?int $maxPriceMinor = null, bool $inStockOnly = true): array
    {
        $limit = max(1, min($limit, 10));
        $ids = [];

        if (trim($query) !== '' && class_exists(self::SEARCH_ACTION)) {
            try {
                /** @var Collection<int, mixed> $found */
                $found = collect(app(self::SEARCH_ACTION)->handle($query, $limit * 2));
                $ids = array_values($found->map(fn ($p) => $p instanceof Product ? $p->id : (is_array($p) ? ($p['id'] ?? $p['product_id'] ?? null) : $p))->filter()->map(fn ($id) => (string) $id)->all());
            } catch (Throwable $e) {
                report($e);
            }
        }

        if ($ids === []) {
            $ids = self::localSearch($query, $limit * 2, $embedding);
        }

        $infos = self::load($ids);
        $infos = array_values(array_filter($infos, function (array $p) use ($minPriceMinor, $maxPriceMinor, $inStockOnly): bool {
            if ($inStockOnly && ! $p['in_stock']) {
                return false;
            }
            if ($minPriceMinor !== null && $p['max_price_minor'] < $minPriceMinor) {
                return false;
            }

            return ! ($maxPriceMinor !== null && $p['price_minor'] > $maxPriceMinor);
        }));

        return array_slice($infos, 0, $limit);
    }

    /**
     * Product infos for the given ids, in the given order (tenant-scoped, active products only).
     *
     * @param  list<string>  $ids
     * @return list<array<string, mixed>>
     */
    public static function load(array $ids): array
    {
        if ($ids === []) {
            return [];
        }

        $products = Product::query()
            ->whereIn('id', $ids)
            ->where('status', ProductStatus::Active)
            ->with(['variants' => fn ($q) => $q->orderBy('position'), 'images' => fn ($q) => $q->orderBy('position')])
            ->get()
            ->keyBy('id');

        $out = [];
        foreach ($ids as $id) {
            if ($p = $products->get($id)) {
                $out[] = self::info($p);
            }
        }

        return $out;
    }

    /**
     * @return array<string, mixed>
     */
    public static function info(Product $p): array
    {
        $variants = $p->variants->map(fn (ProductVariant $v): array => self::variant($v))->values()->all();
        $prices = array_column($variants, 'price_minor');
        $inStockPrices = array_column(array_filter($variants, fn (array $v): bool => $v['in_stock']), 'price_minor');
        $min = $inStockPrices !== [] ? min($inStockPrices) : ($prices !== [] ? min($prices) : 0);
        $cheapest = collect($variants)->firstWhere('price_minor', $min);
        $images = $p->images->pluck('url')->map(fn ($u) => (string) $u)->values()->all();

        return [
            'product_id' => (string) $p->id,
            'name' => (string) $p->name,
            'category' => $p->category ?? null,
            'description' => $p->description ? mb_substr((string) $p->description, 0, 600) : null,
            'tags' => (array) ($p->tags ?? []),
            'option_names' => (array) ($p->option_names ?? []),
            'price_minor' => (int) $min,
            'max_price_minor' => (int) ($prices !== [] ? max($prices) : 0),
            'compare_at_price_minor' => $cheapest['compare_at_price_minor'] ?? null,
            'in_stock' => collect($variants)->contains('in_stock', true),
            'image_url' => $images[0] ?? null,
            'images' => array_slice($images, 0, 5),
            'variants' => $variants,
        ];
    }

    /**
     * @return array{variant_id: string, title: string, sku: string|null, options: array<string, mixed>, price_minor: int, compare_at_price_minor: int|null, stock_qty: int|null, in_stock: bool}
     */
    public static function variant(ProductVariant $v): array
    {
        $price = (int) $v->price_minor;
        $available = $v->track_stock ? $v->available() : null;

        if (class_exists(self::AVAILABILITY_ACTION)) {
            try {
                $a = app(self::AVAILABILITY_ACTION)->handle($v);
                $price = $a['price_minor'];
                $available = $v->track_stock ? $a['available'] : null;
            } catch (Throwable $e) {
                report($e);
            }
        }

        $compare = $v->compare_at_price_minor !== null && (int) $v->compare_at_price_minor > $price ? (int) $v->compare_at_price_minor : null;

        return [
            'variant_id' => (string) $v->id,
            'title' => (string) $v->title,
            'sku' => $v->sku,
            'options' => (array) ($v->options ?? []),
            'price_minor' => $price,
            'compare_at_price_minor' => $compare,
            'stock_qty' => $available,
            'in_stock' => $available === null || $available > 0,
        ];
    }

    /**
     * Compact view for the model.
     *
     * @param  array<string, mixed>  $p
     * @return array<string, mixed>
     */
    public static function compact(array $p, int $maxVariants = 8): array
    {
        $out = [
            'product_id' => $p['product_id'],
            'name' => $p['name'],
            'category' => $p['category'],
            'price_minor' => $p['price_minor'],
        ];
        if ($p['max_price_minor'] !== $p['price_minor']) {
            $out['max_price_minor'] = $p['max_price_minor'];
        }
        if ($p['compare_at_price_minor']) {
            $out['compare_at_price_minor'] = $p['compare_at_price_minor'];
        }
        $out['in_stock'] = $p['in_stock'];
        $out['option_names'] = $p['option_names'];
        $out['variants'] = array_map(fn (array $v): array => [
            'variant_id' => $v['variant_id'],
            'title' => $v['title'],
            'price_minor' => $v['price_minor'],
            'stock_qty' => $v['stock_qty'],
            'in_stock' => $v['in_stock'],
        ], array_slice($p['variants'], 0, $maxVariants));
        if (count($p['variants']) > $maxVariants) {
            $out['more_variants'] = count($p['variants']) - $maxVariants;
        }
        $out['image_url'] = $p['image_url'];

        return $out;
    }

    /**
     * @param  array<string, mixed>  $p
     * @return array{product_id: string, variant_id: string|null, title: string, subtitle: string|null, price_minor: int, image_url: string|null, in_stock: bool}
     */
    public static function card(array $p): array
    {
        return [
            'product_id' => $p['product_id'],
            'variant_id' => null,
            'title' => $p['name'],
            'subtitle' => $p['category'],
            'price_minor' => $p['price_minor'],
            'image_url' => $p['image_url'],
            'in_stock' => $p['in_stock'],
        ];
    }

    /**
     * Fallback: trigram + ILIKE on name/category/description, plus vector similarity when embeddings exist, fused
     * with reciprocal rank fusion.
     *
     * @param  array{vector: list<float>, model: string}|null  $embedding
     * @return list<string>
     */
    private static function localSearch(string $query, int $limit, ?array $embedding): array
    {
        $q = trim($query);
        $base = Product::query()->where('status', ProductStatus::Active);

        if ($q === '') {
            return array_values($base->latest('updated_at')->limit($limit)->pluck('id')->map(fn ($id) => (string) $id)->all());
        }

        $lists = [];
        $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $q).'%';
        $lists[] = array_values((clone $base)
            ->where(fn ($w) => $w->whereRaw('greatest(similarity(name, ?), word_similarity(?, name)) > 0.2', [$q, $q])
                ->orWhere('name', 'ilike', $like)
                ->orWhere('category', 'ilike', $like)
                ->orWhereRaw('tags::text ilike ?', [$like])
                ->orWhere('description', 'ilike', $like))
            ->orderByRaw('greatest(similarity(name, ?), word_similarity(?, name)) desc', [$q, $q])
            ->limit(50)
            ->pluck('id')->map(fn ($id) => (string) $id)->all());

        // Each word on its own (Banglish queries like "lal shari dam koto").
        $words = array_values(array_filter(preg_split('/\s+/u', mb_strtolower($q)) ?: [], fn (string $w): bool => mb_strlen($w) >= 3));
        if (count($words) > 1) {
            $lists[] = array_values((clone $base)
                ->where(function ($w) use ($words): void {
                    foreach ($words as $word) {
                        $w->orWhere('name', 'ilike', '%'.$word.'%')->orWhereRaw('tags::text ilike ?', ['%'.$word.'%']);
                    }
                })
                ->limit(50)->pluck('id')->map(fn ($id) => (string) $id)->all());
        }

        if ($embedding !== null) {
            try {
                $lists[] = array_values((clone $base)
                    ->whereNotNull('embedding')
                    ->where('embedding_model', $embedding['model'])
                    ->orderByRaw('embedding <=> ?::vector', [Vector::literal($embedding['vector'])])
                    ->limit(30)->pluck('id')->map(fn ($id) => (string) $id)->all());
            } catch (Throwable $e) {
                report($e);
            }
        }

        return array_slice(array_keys(self::rrf($lists)), 0, $limit);
    }

    /**
     * Reciprocal rank fusion of several ranked id lists.
     *
     * @param  list<list<string>>  $lists
     * @return array<string, float> id => score, best first
     */
    public static function rrf(array $lists, int $k = 60): array
    {
        $scores = [];
        foreach ($lists as $list) {
            foreach ($list as $i => $id) {
                $scores[$id] = ($scores[$id] ?? 0) + 1 / ($k + $i + 1);
            }
        }
        arsort($scores);

        return $scores;
    }
}
