<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Models\AiUsageEvent;
use App\Models\Workspace;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * AI usage for a workspace over a period: replies (the metering unit), tokens, cost in USD micros and in BDT
 * (config ai-engine.usd_to_bdt), per provider, per purpose and per day (Asia/Dhaka). Used by the WORKSPACE
 * settings/usage page, the admin AI-cost page and GET /api/v1/ai/usage.
 *
 * Period: today | 7d | 30d | this_month | last_month, or [from, to] (dates or Carbon instances).
 */
final class UsageSummary
{
    public const PERIODS = ['today', '7d', '30d', 'this_month', 'last_month'];

    /**
     * @param  string|array{0: mixed, 1: mixed}  $period
     * @return array<string, mixed>
     */
    public function handle(Workspace $workspace, string|array $period = '30d'): array
    {
        [$from, $to, $key] = self::range($period);
        $rate = (float) config('ai-engine.usd_to_bdt', 122.0);
        $toBdt = fn (int|float $micros): float => round($micros / 1_000_000 * $rate, 2);

        $base = fn () => AiUsageEvent::query()->forWorkspace($workspace)->where('created_at', '>=', $from)->where('created_at', '<', $to);

        $totals = $base()->selectRaw('
            count(*) as calls,
            count(*) filter (where not success) as failed_calls,
            count(*) filter (where is_reply) as replies,
            coalesce(sum(input_tokens), 0) as input_tokens,
            coalesce(sum(output_tokens), 0) as output_tokens,
            coalesce(sum(audio_seconds), 0) as audio_seconds,
            coalesce(sum(cost_usd_micros), 0) as cost_usd_micros
        ')->toBase()->first();

        $byProvider = $base()->selectRaw('provider,
            count(*) as calls, count(*) filter (where not success) as failed_calls, count(*) filter (where is_reply) as replies,
            coalesce(sum(input_tokens), 0) as input_tokens, coalesce(sum(output_tokens), 0) as output_tokens,
            coalesce(sum(cost_usd_micros), 0) as cost_usd_micros')
            ->groupBy('provider')->orderByDesc('cost_usd_micros')->toBase()->get();

        $byPurpose = $base()->selectRaw('purpose, count(*) as calls, coalesce(sum(cost_usd_micros), 0) as cost_usd_micros,
            coalesce(sum(input_tokens + output_tokens), 0) as tokens')
            ->groupBy('purpose')->orderByDesc('cost_usd_micros')->toBase()->get();

        $daily = $base()->selectRaw("(created_at at time zone 'Asia/Dhaka')::date as day, count(*) filter (where is_reply) as replies,
            coalesce(sum(cost_usd_micros), 0) as cost_usd_micros, coalesce(sum(input_tokens + output_tokens), 0) as tokens")
            ->groupBy(DB::raw('1'))->orderBy(DB::raw('1'))->toBase()->get();

        $costMicros = (int) ($totals->cost_usd_micros ?? 0);
        $replies = (int) ($totals->replies ?? 0);

        return [
            'period' => ['key' => $key, 'from' => $from->toIso8601String(), 'to' => $to->toIso8601String()],
            'usd_to_bdt' => $rate,
            'replies' => $replies,
            'calls' => (int) ($totals->calls ?? 0),
            'failed_calls' => (int) ($totals->failed_calls ?? 0),
            'tokens' => [
                'input' => (int) ($totals->input_tokens ?? 0),
                'output' => (int) ($totals->output_tokens ?? 0),
                'total' => (int) ($totals->input_tokens ?? 0) + (int) ($totals->output_tokens ?? 0),
            ],
            'audio_seconds' => (int) ($totals->audio_seconds ?? 0),
            'cost_usd_micros' => $costMicros,
            'cost_usd' => round($costMicros / 1_000_000, 4),
            'cost_bdt' => $toBdt($costMicros),
            'cost_per_reply_bdt' => $replies > 0 ? round($toBdt($costMicros) / $replies, 2) : null,
            'by_provider' => $byProvider->map(fn ($r): array => [
                'provider' => (string) $r->provider,
                'calls' => (int) $r->calls,
                'failed_calls' => (int) $r->failed_calls,
                'replies' => (int) $r->replies,
                'input_tokens' => (int) $r->input_tokens,
                'output_tokens' => (int) $r->output_tokens,
                'cost_usd_micros' => (int) $r->cost_usd_micros,
                'cost_bdt' => $toBdt((int) $r->cost_usd_micros),
            ])->values()->all(),
            'by_purpose' => $byPurpose->map(fn ($r): array => [
                'purpose' => (string) $r->purpose,
                'calls' => (int) $r->calls,
                'tokens' => (int) $r->tokens,
                'cost_usd_micros' => (int) $r->cost_usd_micros,
                'cost_bdt' => $toBdt((int) $r->cost_usd_micros),
            ])->values()->all(),
            'daily' => $daily->map(fn ($r): array => [
                'day' => (string) $r->day,
                'replies' => (int) $r->replies,
                'tokens' => (int) $r->tokens,
                'cost_bdt' => $toBdt((int) $r->cost_usd_micros),
            ])->values()->all(),
        ];
    }

    /**
     * @param  string|array{0: mixed, 1: mixed}  $period
     * @return array{0: CarbonImmutable, 1: CarbonImmutable, 2: string}
     */
    public static function range(string|array $period): array
    {
        $now = CarbonImmutable::now('Asia/Dhaka');

        if (is_array($period)) {
            $from = CarbonImmutable::parse($period[0], 'Asia/Dhaka')->startOfDay();
            $to = CarbonImmutable::parse($period[1], 'Asia/Dhaka')->endOfDay()->addMicrosecond();

            return [$from->utc(), $to->utc(), 'custom'];
        }

        [$from, $to] = match ($period) {
            'today' => [$now->startOfDay(), $now->endOfDay()],
            '7d' => [$now->subDays(6)->startOfDay(), $now->endOfDay()],
            'this_month' => [$now->startOfMonth(), $now->endOfMonth()],
            'last_month' => [$now->subMonthNoOverflow()->startOfMonth(), $now->subMonthNoOverflow()->endOfMonth()],
            default => [$now->subDays(29)->startOfDay(), $now->endOfDay()],
        };

        return [$from->utc(), $to->addMicrosecond()->utc(), in_array($period, self::PERIODS, true) ? $period : '30d'];
    }
}
