<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Settings;

use App\Models\AiUsageEvent;
use App\Models\Workspace;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * AI usage for a workspace over a period: replies, tokens, cost per provider and a daily series. Reads
 * `ai_usage_events` and `usage_counters` directly (read-only).
 */
final class GetUsageSummary
{
    public const array PERIODS = ['7d' => 7, '30d' => 30, '90d' => 90];

    /**
     * @return array{period: string, from: string, to: string, ai_replies: int, messages_in: int, messages_out: int, calls: int, failed_calls: int, input_tokens: int, output_tokens: int, cost_usd_micros: int, by_provider: list<array{provider: string, calls: int, replies: int, input_tokens: int, output_tokens: int, cost_usd_micros: int}>, by_purpose: list<array{purpose: string, calls: int, cost_usd_micros: int}>, daily: list<array{day: string, ai_replies: int, cost_usd_micros: int}>}
     */
    public function handle(Workspace $workspace, string $period = '30d'): array
    {
        $days = self::PERIODS[$period] ?? 30;
        $tz = $workspace->timezone ?: 'Asia/Dhaka';
        $to = CarbonImmutable::now($tz)->endOfDay();
        $from = $to->subDays($days - 1)->startOfDay();

        $events = AiUsageEvent::query()->forWorkspace($workspace)->whereBetween('created_at', [$from->utc(), $to->utc()]);

        $totals = (clone $events)->selectRaw(
            'count(*) as calls, sum(case when success then 0 else 1 end) as failed, sum(case when is_reply and success then 1 else 0 end) as replies,
             coalesce(sum(input_tokens),0) as input_tokens, coalesce(sum(output_tokens),0) as output_tokens, coalesce(sum(cost_usd_micros),0) as cost',
        )->toBase()->first();

        $byProvider = array_values((clone $events)
            ->selectRaw('provider, count(*) as calls, sum(case when is_reply and success then 1 else 0 end) as replies,
                coalesce(sum(input_tokens),0) as input_tokens, coalesce(sum(output_tokens),0) as output_tokens, coalesce(sum(cost_usd_micros),0) as cost')
            ->groupBy('provider')->orderByDesc('cost')->toBase()->get()
            ->map(fn ($r): array => [
                'provider' => (string) $r->provider,
                'calls' => (int) $r->calls,
                'replies' => (int) $r->replies,
                'input_tokens' => (int) $r->input_tokens,
                'output_tokens' => (int) $r->output_tokens,
                'cost_usd_micros' => (int) $r->cost,
            ])->all());

        $byPurpose = array_values((clone $events)
            ->selectRaw('purpose, count(*) as calls, coalesce(sum(cost_usd_micros),0) as cost')
            ->groupBy('purpose')->orderByDesc('calls')->toBase()->get()
            ->map(fn ($r): array => ['purpose' => (string) $r->purpose, 'calls' => (int) $r->calls, 'cost_usd_micros' => (int) $r->cost])
            ->all());

        $counters = DB::table('usage_counters')
            ->where('workspace_id', $workspace->id)
            ->whereBetween('day', [$from->toDateString(), $to->toDateString()])
            ->get(['day', 'metric', 'value']);

        $daily = [];
        for ($d = $from; $d <= $to; $d = $d->addDay()) {
            $daily[$d->toDateString()] = ['day' => $d->toDateString(), 'ai_replies' => 0, 'cost_usd_micros' => 0];
        }

        $sums = ['ai_replies' => 0, 'messages_in' => 0, 'messages_out' => 0];
        foreach ($counters as $c) {
            $day = substr((string) $c->day, 0, 10);
            if (isset($sums[$c->metric])) {
                $sums[$c->metric] += (int) $c->value;
            }
            if (! isset($daily[$day])) {
                continue;
            }
            if ($c->metric === 'ai_replies') {
                $daily[$day]['ai_replies'] = (int) $c->value;
            } elseif ($c->metric === 'llm_cost_usd_micros') {
                $daily[$day]['cost_usd_micros'] = (int) $c->value;
            }
        }

        return [
            'period' => $period,
            'from' => $from->toIso8601String(),
            'to' => $to->toIso8601String(),
            'ai_replies' => max($sums['ai_replies'], (int) ($totals->replies ?? 0)),
            'messages_in' => $sums['messages_in'],
            'messages_out' => $sums['messages_out'],
            'calls' => (int) ($totals->calls ?? 0),
            'failed_calls' => (int) ($totals->failed ?? 0),
            'input_tokens' => (int) ($totals->input_tokens ?? 0),
            'output_tokens' => (int) ($totals->output_tokens ?? 0),
            'cost_usd_micros' => (int) ($totals->cost ?? 0),
            'by_provider' => $byProvider,
            'by_purpose' => $byPurpose,
            'daily' => array_values($daily),
        ];
    }
}
