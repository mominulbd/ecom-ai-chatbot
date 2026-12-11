<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Casts\Vector;
use App\Enums\ProductStatus;
use App\Models\CommerceSetting;
use App\Models\Product;
use App\Services\Ai\AiGateway;
use App\Support\BanglaDigits;
use Illuminate\Support\Collection;
use Throwable;

/**
 * Product search for the AI agent and pickers: keyword (ILIKE on name/name_en/sku/tags/category + trigram
 * similarity) merged with pgvector similarity on product embeddings when they exist. Active products only;
 * sold-out products are dropped when the "hide from AI when sold out" rule (or the product flag) is on.
 */
final class SearchProducts
{
    /**
     * @return Collection<int, Product>
     */
    public function handle(string $query, int $limit = 5, bool $includeSoldOut = false): Collection
    {
        $q = trim(BanglaDigits::toLatin($query));
        if ($q === '') {
            return collect();
        }
        $like = '%'.addcslashes(mb_strtolower($q), '\\%_').'%';

        $keyword = Product::query()
            ->where('status', ProductStatus::Active)
            ->where(function ($w) use ($like, $q) {
                $w->whereRaw('lower(name) like ?', [$like])
                    ->orWhereRaw('lower(coalesce(name_en, \'\')) like ?', [$like])
                    ->orWhereRaw('lower(coalesce(category, \'\')) like ?', [$like])
                    ->orWhereRaw('lower(tags::text) like ?', [$like])
                    ->orWhereHas('variants', fn ($v) => $v->whereRaw('lower(coalesce(sku, \'\')) like ?', [$like]))
                    ->orWhereRaw('similarity(name, ?) > 0.2', [$q]);
            })
            ->orderByRaw('similarity(name, ?) desc', [$q])
            ->limit($limit * 2)
            ->get();

        $semantic = collect();
        if (Product::query()->whereNotNull('embedding')->exists() && class_exists(AiGateway::class)) {
            try {
                $vector = app(AiGateway::class)->embed([$query])->vectors[0] ?? null;
                if ($vector) {
                    $semantic = Product::query()
                        ->where('status', ProductStatus::Active)
                        ->whereNotNull('embedding')
                        ->orderByRaw('embedding <=> ?::vector', [Vector::literal($vector)])
                        ->limit($limit)
                        ->get();
                }
            } catch (Throwable) {
                // No AI provider: keyword results only.
            }
        }

        $hide = CommerceSetting::current()->rule('hide_from_ai_when_sold_out');
        $variants = fn ($q) => $q->where('is_active', true)->orderBy('position');

        return $keyword->merge($semantic)->unique('id')
            ->load(['variants' => $variants, 'images' => fn ($q) => $q->orderBy('position')])
            ->filter(function (Product $p) use ($hide, $includeSoldOut) {
                if ($includeSoldOut || (! $hide && ! $p->hide_when_sold_out)) {
                    return true;
                }

                return $p->variants->contains(fn ($v) => ! $v->track_stock || $v->available() > 0);
            })
            ->take($limit)
            ->values();
    }
}
