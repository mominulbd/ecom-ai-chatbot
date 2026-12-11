<?php

declare(strict_types=1);

namespace App\Actions\Commerce;

use App\Enums\OrderStatus;
use App\Models\Order;
use App\Services\Commerce\OrderRules;
use App\Support\BanglaDigits;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Order list query shared by web + API. Filters: q (number / name / phone), status, source, channel,
 * delivery_zone_id, contact_id, conversation_id, from / to (Y-m-d, Asia/Dhaka days).
 */
final class ListOrders
{
    /**
     * @param  array<string, mixed>  $f
     * @return Builder<Order>
     */
    public function query(array $f): Builder
    {
        $q = Order::query()
            ->with(['deliveryZone', 'conversation:id,channel_type'])
            ->withCount('items')
            ->withSum('items as items_quantity', 'quantity')
            ->addSelect(['first_item_name' => DB::table('order_items')->select('product_name')
                ->whereColumn('order_items.order_id', 'orders.id')->orderBy('created_at')->orderBy('id')->limit(1)]);

        if (filled($f['q'] ?? null)) {
            $raw = trim((string) $f['q']);
            $digits = preg_replace('/\D/', '', BanglaDigits::toLatin($raw));
            $number = OrderRules::parseOrderNumber($raw);
            $q->where(function ($w) use ($raw, $digits, $number) {
                $w->whereRaw('customer_name ilike ?', ['%'.addcslashes($raw, '\\%_').'%']);
                if ($number !== null) {
                    $w->orWhere('number', $number);
                }
                if (strlen((string) $digits) >= 4) {
                    $w->orWhere('customer_phone', 'like', '%'.(str_starts_with($digits, '880') ? substr($digits, 3) : ltrim($digits, '0')).'%');
                }
            });
        }
        foreach (['status', 'source', 'delivery_zone_id', 'contact_id', 'conversation_id', 'district'] as $col) {
            if (filled($f[$col] ?? null)) {
                $q->where($col, $f[$col]);
            }
        }
        if (filled($f['channel'] ?? null)) {
            $q->where(fn ($w) => $w->where('source', $f['channel'])->orWhereHas('conversation', fn ($c) => $c->where('channel_type', $f['channel'])));
        }
        $tz = 'Asia/Dhaka';
        if (filled($f['from'] ?? null)) {
            $q->where('created_at', '>=', CarbonImmutable::parse((string) $f['from'], $tz)->startOfDay()->utc());
        }
        if (filled($f['to'] ?? null)) {
            $q->where('created_at', '<', CarbonImmutable::parse((string) $f['to'], $tz)->addDay()->startOfDay()->utc());
        }

        return $q->orderByDesc('created_at')->orderByDesc('id');
    }

    /**
     * @return array<string, int> status => count, plus "all"
     */
    public function counts(): array
    {
        $rows = Order::query()->selectRaw('status, count(*) as n')->groupBy('status')->pluck('n', 'status');
        $out = ['all' => (int) $rows->sum()];
        foreach (OrderStatus::cases() as $s) {
            $out[$s->value] = (int) ($rows[$s->value] ?? 0);
        }

        return $out;
    }

    /**
     * Header KPIs (Figma Orders list).
     *
     * @return array{today: int, today_delta_pct: float|null, pending_confirmation: int, pending_over_2h: int, cod_due_minor: int, in_transit: int, ready_to_ship: int, return_rate_pct: float}
     */
    public function stats(): array
    {
        $tz = 'Asia/Dhaka';
        $today = CarbonImmutable::now($tz)->startOfDay()->utc();
        $yesterday = $today->subDay();
        $todayCount = Order::query()->where('created_at', '>=', $today)->count();
        $yesterdayCount = Order::query()->whereBetween('created_at', [$yesterday, $today])->count();
        $pending = Order::query()->where('status', OrderStatus::Draft);
        $since30 = CarbonImmutable::now()->subDays(30);
        $finished = Order::query()->where('created_at', '>=', $since30)->whereIn('status', ['delivered', 'returned'])->count();
        $returned = Order::query()->where('created_at', '>=', $since30)->where('status', 'returned')->count();

        return [
            'today' => $todayCount,
            'today_delta_pct' => $yesterdayCount > 0 ? round(($todayCount - $yesterdayCount) / $yesterdayCount * 100, 1) : null,
            'pending_confirmation' => (clone $pending)->count(),
            'pending_over_2h' => (clone $pending)->where('created_at', '<', now()->subHours(2))->count(),
            'cod_due_minor' => (int) Order::query()->whereIn('status', ['confirmed', 'packed', 'shipped'])->where('payment_status', 'unpaid')->sum('total_minor'),
            'in_transit' => Order::query()->where('status', 'shipped')->count(),
            'ready_to_ship' => Order::query()->whereIn('status', ['confirmed', 'packed'])->count(),
            'return_rate_pct' => $finished > 0 ? round($returned / $finished * 100, 1) : 0.0,
        ];
    }
}
