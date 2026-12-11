<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Models\CommerceSetting;
use App\Models\Order;
use App\Models\ProductVariant;
use App\Models\StockMovement;
use App\Models\StockWaitlist;
use App\Support\BanglaDigits;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Inventory screen data (web + API): KPIs, variant stock query, demand for sold-out variants, movement log.
 */
final class InventoryOverview
{
    /**
     * Variant rows. Filters: tab (all|low|out|reserved), q, category_id, sort (low_first|name|on_hand).
     *
     * @param  array<string, mixed>  $f
     * @return Builder<ProductVariant>
     */
    public function variants(array $f): Builder
    {
        $t = CommerceSetting::current()->low_stock_threshold;
        $since = now()->subDays(30);
        $q = ProductVariant::query()
            ->select('product_variants.*')
            ->join('products', 'products.id', '=', 'product_variants.product_id')
            ->whereNull('products.deleted_at')
            ->where('products.status', '!=', 'archived')
            ->with(['product.images' => fn ($i) => $i->orderBy('position')])
            ->selectRaw('coalesce(products.low_stock_threshold, ?) as reorder_level', [$t])
            ->selectSub(fn ($s) => $s->from('stock_waitlist')->selectRaw('count(*)')->whereColumn('stock_waitlist.variant_id', 'product_variants.id')->whereNull('notified_at'), 'waitlist_count')
            ->selectSub(fn ($s) => $s->from('stock_movements')->selectRaw('coalesce(-sum(delta), 0)')->whereColumn('stock_movements.variant_id', 'product_variants.id')->where('reason', 'sale')->where('created_at', '>=', $since), 'sold_30d');

        $tab = $f['tab'] ?? 'all';
        $avail = '(product_variants.stock_qty - product_variants.reserved_qty)';
        match ($tab) {
            'low' => $q->where('product_variants.track_stock', true)->whereRaw("$avail > 0 and $avail <= coalesce(products.low_stock_threshold, ?)", [$t]),
            'out' => $q->where('product_variants.track_stock', true)->whereRaw("$avail <= 0"),
            'reserved' => $q->where('product_variants.reserved_qty', '>', 0),
            default => null,
        };
        if (filled($f['q'] ?? null)) {
            $term = '%'.addcslashes(mb_strtolower(BanglaDigits::toLatin(trim((string) $f['q']))), '\\%_').'%';
            $q->where(fn ($w) => $w->whereRaw('lower(products.name) like ?', [$term])
                ->orWhereRaw('lower(product_variants.title) like ?', [$term])
                ->orWhereRaw("lower(coalesce(product_variants.sku, '')) like ?", [$term]));
        }
        if (filled($f['category_id'] ?? null)) {
            $q->where('products.category_id', $f['category_id']);
        }
        if (filled($f['product_id'] ?? null)) {
            $q->where('product_variants.product_id', $f['product_id']);
        }

        return match ($f['sort'] ?? 'low_first') {
            'name' => $q->orderBy('products.name')->orderBy('product_variants.position'),
            'on_hand' => $q->orderByDesc('product_variants.stock_qty')->orderBy('product_variants.id'),
            default => $q->orderByRaw("case when product_variants.track_stock then $avail else 999999 end asc")->orderBy('products.name')->orderBy('product_variants.id'),
        };
    }

    /**
     * @return array<string, int>
     */
    public function kpis(): array
    {
        $t = CommerceSetting::current()->low_stock_threshold;
        $row = DB::table('product_variants as v')
            ->join('products as p', 'p.id', '=', 'v.product_id')
            ->where('v.workspace_id', CurrentWorkspace::id())
            ->whereNull('v.deleted_at')->whereNull('p.deleted_at')->where('p.status', '!=', 'archived')->where('v.track_stock', true)
            ->selectRaw('count(*) as variants, coalesce(sum(greatest(v.stock_qty, 0)), 0) as on_hand, coalesce(sum(v.reserved_qty), 0) as reserved')
            ->selectRaw('coalesce(sum(greatest(v.stock_qty, 0) * v.price_minor), 0) as value_minor')
            ->selectRaw('coalesce(sum(greatest(v.stock_qty, 0) * coalesce(p.cost_price_minor, 0)), 0) as cost_minor')
            ->selectRaw('count(*) filter (where (v.stock_qty - v.reserved_qty) > 0 and (v.stock_qty - v.reserved_qty) <= coalesce(p.low_stock_threshold, ?)) as low', [$t])
            ->selectRaw('count(*) filter (where (v.stock_qty - v.reserved_qty) <= 0) as out_of_stock')
            ->first();
        $weekAgo = now()->subDays(7);
        $deltaWeek = (int) StockMovement::query()->where('created_at', '>=', $weekAgo)->sum('delta');

        return [
            'variants' => (int) $row->variants,
            'on_hand' => (int) $row->on_hand,
            'on_hand_delta_7d' => $deltaWeek,
            'stock_value_minor' => (int) $row->value_minor,
            'cost_value_minor' => (int) $row->cost_minor,
            'low_stock' => (int) $row->low,
            'out_of_stock' => (int) $row->out_of_stock,
            'reserved' => (int) $row->reserved,
            'reserved_orders' => Order::query()->whereIn('status', ['confirmed', 'packed'])->count(),
        ];
    }

    /**
     * Tab counts.
     *
     * @return array<string, int>
     */
    public function counts(): array
    {
        $c = fn (string $tab) => $this->variants(['tab' => $tab])->reorder()->count();

        return ['all' => $c('all'), 'low' => $c('low'), 'out' => $c('out'), 'reserved' => $c('reserved')];
    }

    /**
     * Sold-out variants customers asked for in the last 7 days (AI demand banner).
     *
     * @return array{customers: int, variants: list<array{variant_id: ?string, product_name: string, variant_title: ?string, waiting: int}>}
     */
    public function demand(): array
    {
        $rows = StockWaitlist::query()
            ->whereNull('notified_at')->where('created_at', '>=', now()->subDays(7))
            ->with(['product:id,name', 'variant'])
            ->get()
            ->filter(fn ($w) => $w->variant === null || $w->variant->available() <= 0)
            ->groupBy(fn ($w) => $w->variant_id ?? $w->product_id)
            ->map(fn (Collection $g) => [
                'variant_id' => $g->first()->variant_id,
                'product_name' => (string) $g->first()->product?->name,
                'variant_title' => $g->first()->variant?->title,
                'waiting' => $g->count(),
            ])
            ->sortByDesc('waiting')->values();

        return ['customers' => (int) $rows->sum('waiting'), 'variants' => array_values($rows->take(5)->all())];
    }

    /**
     * @return Collection<int, StockMovement>
     */
    public function movements(int $limit = 5): Collection
    {
        return StockMovement::query()->with(['product:id,name', 'variant:id,title', 'order:id,number', 'actor:id,name'])
            ->whereNotIn('reason', ['reserved'])
            ->latest('created_at')->limit($limit)->get();
    }
}
