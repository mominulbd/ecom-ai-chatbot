<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\Billing\BillingPaymentStatus;
use App\Enums\Billing\PaymentPurpose;
use App\Models\Payment;
use App\Models\Workspace;
use App\Services\Billing\Entitlements;
use Illuminate\Support\Facades\DB;

/**
 * Extra data for the billing overview (Figma 33:31089): the cycle's daily AI replies with a forecast,
 * this month's spend, and WhatsApp free service-message use.
 */
final class BuildBillingOverview
{
    public function __construct(private readonly Entitlements $entitlements) {}

    /**
     * @return array{daily: list<array{day: string, count: int, forecast: bool}>, average: int, peak: int, peak_day: string|null, forecast_total: int, cycle_day: int, cycle_days: int, month_spend: array{plan_minor: int, topup_minor: int}, wa_free: array{used: int, limit: int}}
     */
    public function handle(Workspace $workspace): array
    {
        $sub = $this->entitlements->subscription($workspace);
        $tz = 'Asia/Dhaka';
        $start = $sub->current_period_start->copy()->setTimezone($tz)->startOfDay();
        $end = $sub->current_period_end->copy()->setTimezone($tz)->startOfDay();
        $today = now($tz)->startOfDay();
        $days = max(1, (int) $start->diffInDays($end));

        $counts = DB::table('usage_counters')
            ->where('workspace_id', $workspace->id)
            ->where('metric', 'ai_replies')
            ->whereBetween('day', [$start->toDateString(), $end->toDateString()])
            ->pluck('value', 'day')
            ->mapWithKeys(fn ($v, $k) => [substr((string) $k, 0, 10) => (int) $v]);

        $elapsed = min($days, max(1, (int) $start->diffInDays($today) + 1));
        $used = (int) $counts->sum();
        $average = (int) round($used / $elapsed);
        $peakDay = $counts->sortDesc()->keys()->first();

        $daily = [];
        for ($i = 0; $i < $days; $i++) {
            $day = $start->copy()->addDays($i);
            $future = $day->gt($today);
            $daily[] = [
                'day' => $day->toDateString(),
                'count' => $future ? $average : (int) ($counts[$day->toDateString()] ?? 0),
                'forecast' => $future,
            ];
        }

        $monthStart = now($tz)->startOfMonth()->utc();
        $spend = Payment::query()->forWorkspace($workspace)
            ->where('status', BillingPaymentStatus::Paid)
            ->where('paid_at', '>=', $monthStart)
            ->whereIn('purpose', [PaymentPurpose::Plan, PaymentPurpose::Topup])
            ->selectRaw('purpose, sum(amount_minor) as total')
            ->groupBy('purpose')
            ->pluck('total', 'purpose');

        $waUsed = (int) DB::table('messages')
            ->join('channels', 'channels.id', '=', 'messages.channel_id')
            ->where('messages.workspace_id', $workspace->id)
            ->where('channels.type', 'whatsapp')
            ->where('messages.direction', 'outbound')
            ->where('messages.created_at', '>=', $monthStart)
            ->count();

        return [
            'daily' => $daily,
            'average' => $average,
            'peak' => $peakDay !== null ? (int) $counts[$peakDay] : 0,
            'peak_day' => $peakDay,
            'forecast_total' => $used + $average * max(0, $days - $elapsed),
            'cycle_day' => $elapsed,
            'cycle_days' => $days,
            'month_spend' => [
                'plan_minor' => (int) ($spend['plan'] ?? 0),
                'topup_minor' => (int) ($spend['topup'] ?? 0),
            ],
            'wa_free' => ['used' => $waUsed, 'limit' => 1000],
        ];
    }
}
