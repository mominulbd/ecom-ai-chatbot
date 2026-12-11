<?php

declare(strict_types=1);

namespace App\Actions\Couriers;

use App\Enums\Couriers\ConsignmentStatus;
use App\Enums\Couriers\CourierCode;
use App\Enums\Couriers\CourierZone;
use App\Enums\Couriers\RiskTier;
use App\Models\CourierAccount;
use App\Models\CourierConsignment;
use App\Models\CustomerRiskCheck;
use App\Models\Order;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

/**
 * Numbers for Settings → Couriers & delivery: KPI row (30 days vs the previous 30), per-courier stats
 * and fraud-check usage.
 */
final class CourierOverview
{
    /**
     * @return array<string, mixed>
     */
    public function kpis(): array
    {
        $now = now();
        $cur = $this->window($now->copy()->subDays(30), $now);
        $prev = $this->window($now->copy()->subDays(60), $now->copy()->subDays(30));
        $codPending = $this->codPending();

        return [
            'success_rate' => $cur['success_rate'],
            'success_rate_delta' => $cur['success_rate'] !== null && $prev['success_rate'] !== null ? round($cur['success_rate'] - $prev['success_rate'], 1) : null,
            'finished_parcels' => $cur['finished'],
            'avg_days' => $cur['avg_days'],
            'avg_days_delta' => $cur['avg_days'] !== null && $prev['avg_days'] !== null ? round($cur['avg_days'] - $prev['avg_days'], 1) : null,
            'avg_days_inside_dhaka' => $cur['avg_inside'],
            'avg_days_outside_dhaka' => $cur['avg_outside'],
            'cod_pending_minor' => $codPending['total'],
            'cod_pending_couriers' => $codPending['couriers'],
            'cod_pending_delta_minor' => $codPending['delta'],
            'return_rate' => $cur['return_rate'],
            'return_rate_delta' => $cur['return_rate'] !== null && $prev['return_rate'] !== null ? round($cur['return_rate'] - $prev['return_rate'], 1) : null,
            'returned_parcels' => $cur['returned'],
        ];
    }

    /**
     * @return array{finished: int, returned: int, success_rate: float|null, return_rate: float|null, avg_days: float|null, avg_inside: float|null, avg_outside: float|null}
     */
    private function window(CarbonInterface $from, CarbonInterface $to): array
    {
        /** @var Collection<int, CourierConsignment> $rows */
        $rows = CourierConsignment::query()->whereBetween('booked_at', [$from, $to])
            ->whereIn('status', [ConsignmentStatus::Delivered->value, ConsignmentStatus::PartialDelivered->value, ConsignmentStatus::Returned->value])
            ->with('order:id,district,area')->get(['id', 'order_id', 'status', 'booked_at', 'delivered_at']);
        $delivered = $rows->filter(fn ($c) => $c->status !== ConsignmentStatus::Returned);
        $returned = $rows->count() - $delivered->count();
        $days = fn (Collection $c) => $c->filter(fn ($x) => $x->delivered_at && $x->booked_at)->avg(fn ($x) => $x->booked_at->diffInMinutes($x->delivered_at) / 1440);
        $inside = $delivered->filter(fn ($c) => CourierZone::forAddress($c->order?->district, $c->order?->area) !== CourierZone::OutsideDhaka);

        return [
            'finished' => $rows->count(),
            'returned' => $returned,
            'success_rate' => $rows->count() ? round($delivered->count() * 100 / $rows->count(), 1) : null,
            'return_rate' => $rows->count() ? round($returned * 100 / $rows->count(), 1) : null,
            'avg_days' => ($v = $days($delivered)) !== null ? round($v, 1) : null,
            'avg_inside' => ($v = $days($inside)) !== null ? round($v, 1) : null,
            'avg_outside' => ($v = $days($delivered->diff($inside))) !== null ? round($v, 1) : null,
        ];
    }

    /**
     * Delivered COD not yet remitted by the courier (meta.remitted_at empty).
     *
     * @return array{total: int, couriers: int, delta: int}
     */
    private function codPending(): array
    {
        $q = CourierConsignment::query()->whereIn('status', [ConsignmentStatus::Delivered->value, ConsignmentStatus::PartialDelivered->value])
            ->whereRaw("(meta->>'remitted_at') IS NULL");
        $total = (int) (clone $q)->sum('cod_amount_minor');
        $couriers = (int) (clone $q)->distinct()->count('courier');
        $week = (int) (clone $q)->where('delivered_at', '>=', now()->subDays(7))->sum('cod_amount_minor');

        return ['total' => $total, 'couriers' => $couriers, 'delta' => $week];
    }

    /**
     * Per-courier stats keyed by courier code.
     *
     * @return array<string, array{success_rate: float|null, avg_days: float|null, month_parcels: int, active_parcels: int, cod_pending_minor: int}>
     */
    public function perCourier(): array
    {
        $out = [];
        $all = CourierConsignment::query()->where('booked_at', '>=', now()->subDays(90))->get(['courier', 'status', 'booked_at', 'delivered_at', 'cod_amount_minor', 'meta']);
        foreach ($all->groupBy(fn ($c) => $c->courier->value) as $code => $rows) {
            $final = $rows->filter(fn ($c) => in_array($c->status, [ConsignmentStatus::Delivered, ConsignmentStatus::PartialDelivered, ConsignmentStatus::Returned], true));
            $ok = $final->filter(fn ($c) => $c->status !== ConsignmentStatus::Returned);
            $avg = $ok->filter(fn ($c) => $c->delivered_at && $c->booked_at)->avg(fn ($c) => $c->booked_at->diffInMinutes($c->delivered_at) / 1440);
            $out[$code] = [
                'success_rate' => $final->count() ? round($ok->count() * 100 / $final->count()) : null,
                'avg_days' => $avg !== null ? round($avg, 1) : null,
                'month_parcels' => $rows->filter(fn ($c) => $c->booked_at && $c->booked_at->isSameMonth(now()))->count(),
                'active_parcels' => $rows->filter(fn ($c) => $c->status->isActive())->count(),
                'cod_pending_minor' => (int) $ok->filter(fn ($c) => empty(($c->meta ?? [])['remitted_at']))->sum('cod_amount_minor'),
            ];
        }

        return $out;
    }

    /**
     * @return array{checks_this_month: int, check_limit: int, risky_caught: int, advance_saved_minor: int, refusal_rate_before: float|null, refusal_rate_after: float|null}
     */
    public function fraud(int $quota): array
    {
        $acc = CourierAccount::query()->where('courier', CourierCode::BdCourier->value)->first();
        $usage = (int) (($acc?->settings['usage'] ?? [])[now()->format('Y-m')] ?? 0);
        $plan = $acc?->settings['plan'] ?? [];
        $monthStart = now()->startOfMonth();
        $risky = CustomerRiskCheck::query()->where('checked_at', '>=', $monthStart)->whereIn('tier', [RiskTier::Risky->value, RiskTier::Hold->value]);
        $riskyPhones = (clone $risky)->pluck('phone');
        $advance = (int) Order::query()->whereIn('customer_phone', $riskyPhones)->where('created_at', '>=', $monthStart)->sum('delivery_charge_minor');
        $cur = $this->window(now()->subDays(30), now());
        $prev = $this->window(now()->subDays(120), now()->subDays(30));

        return [
            'checks_this_month' => max($usage, (int) ($plan['api_calls'] ?? 0)),
            'check_limit' => (int) ($plan['call_limit'] ?? $quota),
            'risky_caught' => (clone $risky)->count(),
            'advance_saved_minor' => $advance,
            'refusal_rate_before' => $prev['return_rate'],
            'refusal_rate_after' => $cur['return_rate'],
        ];
    }
}
