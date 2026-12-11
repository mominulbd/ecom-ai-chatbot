<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Models\CommerceSetting;
use App\Models\Product;
use App\Support\BanglaDigits;
use Illuminate\Database\Eloquent\Builder;

/**
 * Product list query shared by web + API. Filters: q, status, stock (in|low|out), category_id, sort.
 */
final class ListProducts
{
    private const string AVAILABLE = '(select coalesce(sum(greatest(v.stock_qty - v.reserved_qty, 0)), 0) from product_variants v where v.product_id = products.id and v.deleted_at is null and v.is_active and v.track_stock)';

    private const string UNTRACKED = 'exists (select 1 from product_variants v where v.product_id = products.id and v.deleted_at is null and v.is_active and not v.track_stock)';

    /**
     * @param  array<string, mixed>  $f
     * @return Builder<Product>
     */
    public function query(array $f): Builder
    {
        $q = Product::query()->with([
            'variants' => fn ($v) => $v->orderBy('position'),
            'images' => fn ($i) => $i->orderBy('position'),
        ]);
        if (filled($f['q'] ?? null)) {
            $term = '%'.addcslashes(mb_strtolower(BanglaDigits::toLatin(trim((string) $f['q']))), '\\%_').'%';
            $q->where(fn ($w) => $w->whereRaw('lower(name) like ?', [$term])
                ->orWhereRaw("lower(coalesce(name_en, '')) like ?", [$term])
                ->orWhereRaw('lower(tags::text) like ?', [$term])
                ->orWhereHas('variants', fn ($v) => $v->whereRaw("lower(coalesce(sku, '')) like ?", [$term])));
        }
        if (filled($f['status'] ?? null)) {
            $q->where('status', $f['status']);
        }
        if (filled($f['category_id'] ?? null)) {
            $q->where('category_id', $f['category_id']);
        }
        if (filled($f['stock'] ?? null)) {
            $this->stockFilter($q, (string) $f['stock']);
        }

        return match ($f['sort'] ?? 'newest') {
            'name' => $q->orderBy('name')->orderBy('id'),
            'price_asc' => $q->orderByRaw('(select min(price_minor) from product_variants v where v.product_id = products.id and v.deleted_at is null) asc')->orderBy('id'),
            'price_desc' => $q->orderByRaw('(select max(price_minor) from product_variants v where v.product_id = products.id and v.deleted_at is null) desc')->orderBy('id'),
            'stock' => $q->orderByRaw(self::AVAILABLE.' asc')->orderBy('id'),
            'oldest' => $q->orderBy('created_at')->orderBy('id'),
            default => $q->orderByDesc('created_at')->orderByDesc('id'),
        };
    }

    /**
     * @param  Builder<Product>  $q
     */
    public function stockFilter(Builder $q, string $stock): void
    {
        $t = CommerceSetting::current()->low_stock_threshold;
        $lowVariant = 'exists (select 1 from product_variants v where v.product_id = products.id and v.deleted_at is null and v.is_active and v.track_stock and (v.stock_qty - v.reserved_qty) <= coalesce(products.low_stock_threshold, ?))';
        match ($stock) {
            'out' => $q->whereRaw(self::AVAILABLE.' = 0')->whereRaw('not '.self::UNTRACKED),
            'low' => $q->whereRaw(self::AVAILABLE.' > 0')->whereRaw($lowVariant, [$t]),
            'in' => $q->where(fn ($w) => $w->whereRaw(self::AVAILABLE.' > 0')->orWhereRaw(self::UNTRACKED)),
            default => null,
        };
    }

    /**
     * Tab counts: all, in, low, out, draft.
     *
     * @return array<string, int>
     */
    public function counts(): array
    {
        $count = function (?string $stock = null, ?string $status = null): int {
            $q = Product::query();
            $stock && $this->stockFilter($q, $stock);
            $status ? $q->where('status', $status) : $q->where('status', '!=', 'archived');

            return $q->count();
        };

        return ['all' => Product::query()->count(), 'in' => $count('in', 'active'), 'low' => $count('low', 'active'), 'out' => $count('out', 'active'), 'draft' => $count(null, 'draft'), 'archived' => $count(null, 'archived')];
    }
}
