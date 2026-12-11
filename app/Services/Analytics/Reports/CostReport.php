<?php

declare(strict_types=1);

namespace App\Services\Analytics\Reports;

use App\Models\Workspace;
use App\Services\Analytics\Period;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Figma 12 · Cost & usage (37:15467): AI replies this billing cycle against the plan quota with a run-out forecast,
 * cost per reply, usage by feature, cost and tokens per AI provider (OpenAI / Claude / Gemini / Grok), and WhatsApp
 * numbers with estimated Meta template fees.
 *
 * The quota comes from the BILLING domain's `subscriptions` row when present (ai_replies_quota + credit_balance).
 */
final class CostReport extends Report
{
    /** micro-USD → poisha: micros / 1e6 × rate × 100. */
    public static function usdMicrosToMinor(int|float $micros): int
    {
        return (int) round($micros / 1_000_000 * (float) config('analytics.usd_to_bdt', 122) * 100);
    }

    public function build(Workspace $workspace, Period $period): array
    {
        $cycle = $this->cycle($workspace, $period);
        $used = $this->replies($workspace, $cycle['start'], CarbonImmutable::now());
        $quota = $cycle['quota'];
        $remaining = $quota === null ? null : max(0, $quota + $cycle['credits'] - $used);
        $forecast = $this->forecast($workspace, $cycle, $used);

        $prevStart = $cycle['start']->sub($cycle['start']->diff($cycle['end']));
        $prevUsed = $this->replies($workspace, $prevStart, $cycle['start']);

        $costs = $this->replyCost($workspace, $period->startUtc(), $period->endUtc());
        $prevCosts = $this->replyCost($workspace, $period->previous()->startUtc(), $period->previous()->endUtc());
        $wa = $this->whatsapp($workspace, $period);
        $waPrev = array_sum(array_column($this->whatsapp($workspace, $period->previous()), 'fee_minor'));

        return [
            'cycle' => [
                'start' => $cycle['start']->toIso8601String(),
                'end' => $cycle['end']->toIso8601String(),
                'plan' => $cycle['plan'],
                'quota' => $quota,
                'credits' => $cycle['credits'],
                'used' => $used,
                'remaining' => $remaining,
                'runs_out_at' => $forecast['runs_out_at'],
                'daily_avg' => $forecast['daily_avg'],
            ],
            'kpis' => [
                'replies' => $this->kpi($used, $prevUsed, meta: ['quota' => $quota, 'used_pct' => self::pct($used, $quota), 'neutral' => true]),
                'remaining' => $this->kpi($remaining, null, meta: ['runs_out_at' => $forecast['runs_out_at'], 'days_left' => $forecast['days_left']]),
                'cost_per_reply' => $this->kpi($costs['per_reply_minor'], $prevCosts['per_reply_minor'], 'minor', 'abs', true, ['plan' => $cycle['plan']]),
                'meta_fees' => $this->kpi(array_sum(array_column($wa, 'fee_minor')), $waPrev, 'minor', 'abs', meta: ['neutral' => true]),
            ],
            'forecast' => $forecast['points'],
            'features' => $this->features($workspace, $period),
            'providers' => $this->providers($workspace, $period),
            'whatsapp' => $wa,
            'topup' => config('billing.topup_packs.1'),
            'upgrade' => $this->upgrade(),
            'links' => [
                'billing' => self::link('billing.index'),
                'plans' => self::link('billing.plans'),
                'topup' => self::link('billing.top-up'),
            ],
        ];
    }

    /**
     * @return array{start: CarbonImmutable, end: CarbonImmutable, quota: ?int, credits: int, plan: ?string}
     */
    private function cycle(Workspace $workspace, Period $period): array
    {
        $tz = $period->timezone;
        $sub = Schema::hasTable('subscriptions')
            ? DB::table('subscriptions')->where('workspace_id', $workspace->id)->first()
            : null;

        if ($sub !== null && $sub->current_period_start && $sub->current_period_end) {
            return [
                'start' => CarbonImmutable::parse($sub->current_period_start)->setTimezone($tz),
                'end' => CarbonImmutable::parse($sub->current_period_end)->setTimezone($tz),
                'quota' => (int) $sub->ai_replies_quota,
                'credits' => (int) $sub->credit_balance,
                'plan' => (string) $sub->plan_key,
            ];
        }

        $now = CarbonImmutable::now($tz);

        return ['start' => $now->startOfMonth(), 'end' => $now->endOfMonth(), 'quota' => null, 'credits' => 0, 'plan' => null];
    }

    private function replies(Workspace $workspace, CarbonImmutable $from, CarbonImmutable $to): int
    {
        return (int) DB::table('ai_usage_events')
            ->where('workspace_id', $workspace->id)->where('is_reply', true)->where('success', true)
            ->where('created_at', '>=', $from->utc())->where('created_at', '<', $to->utc())
            ->count();
    }

    /**
     * Cumulative replies per day this cycle + a straight-line projection to the cycle end.
     *
     * @param  array{start: CarbonImmutable, end: CarbonImmutable, quota: ?int, credits: int}  $cycle
     * @return array{points: list<array{date: string, actual: ?int, projected: ?int}>, daily_avg: ?float, runs_out_at: ?string, days_left: ?int}
     */
    private function forecast(Workspace $workspace, array $cycle, int $used): array
    {
        $tz = $cycle['start']->getTimezone()->getName();
        $daily = collect(DB::select(<<<'SQL'
            SELECT (created_at AT TIME ZONE ?)::date AS day, count(*) AS n FROM ai_usage_events
            WHERE workspace_id = ? AND is_reply AND success AND created_at >= ? AND created_at < ?
            GROUP BY 1
            SQL, [$tz, $workspace->id, $cycle['start']->utc(), $cycle['end']->utc()]))
            ->mapWithKeys(fn ($r) => [substr((string) $r->day, 0, 10) => (int) $r->n]);

        $today = CarbonImmutable::now($tz)->startOfDay();
        $elapsed = max(1, (int) $cycle['start']->startOfDay()->diffInDays($today) + 1);
        $avg = $used / $elapsed;
        $limit = $cycle['quota'] === null ? null : $cycle['quota'] + $cycle['credits'];

        $points = [];
        $cum = 0;
        $runsOut = null;
        for ($d = $cycle['start']->startOfDay(); $d->lessThanOrEqualTo($cycle['end']); $d = $d->addDay()) {
            $key = $d->format('Y-m-d');
            if ($d->lessThanOrEqualTo($today)) {
                $cum += $daily[$key] ?? 0;
                $points[] = ['date' => $key, 'actual' => $cum, 'projected' => $d->equalTo($today) ? $cum : null];
            } else {
                $projected = (int) round($used + $avg * $today->diffInDays($d));
                $points[] = ['date' => $key, 'actual' => null, 'projected' => $projected];
                if ($limit !== null && $runsOut === null && $projected >= $limit) {
                    $runsOut = $d;
                }
            }
        }

        return [
            'points' => $points,
            'daily_avg' => round($avg, 1),
            'runs_out_at' => $runsOut?->format('Y-m-d'),
            'days_left' => $runsOut === null ? null : (int) $today->diffInDays($runsOut),
        ];
    }

    /**
     * @return array{replies: int, cost_micros: int, per_reply_minor: ?float}
     */
    private function replyCost(Workspace $workspace, CarbonImmutable $from, CarbonImmutable $to): array
    {
        $row = DB::selectOne(<<<'SQL'
            SELECT count(*) FILTER (WHERE is_reply AND success) AS replies, COALESCE(sum(cost_usd_micros), 0) AS cost
            FROM ai_usage_events WHERE workspace_id = ? AND created_at >= ? AND created_at < ?
            SQL, [$workspace->id, $from, $to]);
        $replies = (int) $row->replies;

        return [
            'replies' => $replies,
            'cost_micros' => (int) $row->cost,
            'per_reply_minor' => $replies > 0 ? round(self::usdMicrosToMinor((int) $row->cost) / $replies, 2) : null,
        ];
    }

    /**
     * AI replies by feature: DM replies, comment replies, image recognition, voice transcription.
     *
     * @return array{total: int, rows: list<array{feature: string, count: int, share: ?float}>}
     */
    private function features(Workspace $workspace, Period $period): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT CASE
                     WHEN operation = 'transcribe' OR purpose = 'transcribe' THEN 'voice'
                     WHEN purpose IN ('vision', 'image') THEN 'image'
                     WHEN purpose IN ('comment', 'comment_reply') THEN 'comment'
                     WHEN purpose = 'reply' THEN 'dm'
                     ELSE 'other' END AS feature,
                   count(*) AS n
            FROM ai_usage_events WHERE workspace_id = ? AND success AND created_at >= ? AND created_at < ?
              AND (is_reply OR operation = 'transcribe' OR purpose IN ('vision', 'image', 'comment', 'comment_reply'))
            GROUP BY 1
            SQL, [$workspace->id, $period->startUtc(), $period->endUtc()]);

        $by = collect($rows)->pluck('n', 'feature');
        $total = (int) $by->sum();

        return [
            'total' => $total,
            'rows' => array_map(fn ($f) => ['feature' => $f, 'count' => (int) ($by[$f] ?? 0), 'share' => self::pct((int) ($by[$f] ?? 0), $total)], ['dm', 'comment', 'image', 'voice']),
        ];
    }

    /**
     * @return list<array{provider: string, calls: int, failures: int, tokens_in: int, tokens_out: int, cost_usd_micros: int, cost_minor: int, share: ?float, latency_ms: ?int}>
     */
    public function providers(Workspace $workspace, Period $period): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT provider, count(*) AS calls, count(*) FILTER (WHERE NOT success) AS failures,
                   COALESCE(sum(input_tokens), 0) AS tin, COALESCE(sum(output_tokens), 0) AS tout,
                   COALESCE(sum(cost_usd_micros), 0) AS cost, avg(latency_ms) AS latency
            FROM ai_usage_events WHERE workspace_id = ? AND created_at >= ? AND created_at < ?
            GROUP BY provider
            SQL, [$workspace->id, $period->startUtc(), $period->endUtc()]);

        $by = collect($rows)->keyBy('provider');
        $total = (int) collect($rows)->sum('cost');
        $order = ['openai', 'anthropic', 'gemini', 'xai'];
        foreach ($by->keys() as $p) {
            if (! in_array($p, $order, true)) {
                $order[] = (string) $p;
            }
        }

        return array_map(function (string $p) use ($by, $total) {
            $r = $by->get($p);
            $cost = (int) ($r->cost ?? 0);

            return [
                'provider' => $p,
                'calls' => (int) ($r->calls ?? 0),
                'failures' => (int) ($r->failures ?? 0),
                'tokens_in' => (int) ($r->tin ?? 0),
                'tokens_out' => (int) ($r->tout ?? 0),
                'cost_usd_micros' => $cost,
                'cost_minor' => self::usdMicrosToMinor($cost),
                'share' => self::pct($cost, $total),
                'latency_ms' => isset($r->latency) ? (int) round((float) $r->latency) : null,
            ];
        }, $order);
    }

    /**
     * WhatsApp numbers: free service conversations and template messages by category with estimated Meta fees.
     *
     * @return list<array<string, mixed>>
     */
    public function whatsapp(Workspace $workspace, Period $period): array
    {
        $rates = (array) config('analytics.meta_fee_minor', ['marketing' => 1100, 'utility' => 160, 'authentication' => 160]);
        $rows = DB::select(<<<'SQL'
            SELECT ch.id, ch.name, ch.username, ch.external_id, ch.status,
                   (SELECT count(*) FROM conversations c WHERE c.channel_id = ch.id AND c.created_at >= ? AND c.created_at < ?) AS service,
                   (SELECT count(*) FROM messages m WHERE m.channel_id = ch.id AND m.direction = 'outbound' AND m.content->>'type' = 'template'
                      AND m.sent_at >= ? AND m.sent_at < ? AND lower(COALESCE(m.content->>'category', (SELECT wt.category FROM whatsapp_templates wt WHERE wt.channel_id = m.channel_id AND wt.name = m.content->>'name' LIMIT 1), 'utility')) = 'marketing') AS marketing,
                   (SELECT count(*) FROM messages m WHERE m.channel_id = ch.id AND m.direction = 'outbound' AND m.content->>'type' = 'template'
                      AND m.sent_at >= ? AND m.sent_at < ? AND lower(COALESCE(m.content->>'category', (SELECT wt.category FROM whatsapp_templates wt WHERE wt.channel_id = m.channel_id AND wt.name = m.content->>'name' LIMIT 1), 'utility')) <> 'marketing') AS utility
            FROM channels ch
            WHERE ch.workspace_id = ? AND ch.type = 'whatsapp'
            ORDER BY ch.created_at
            SQL, [
            $period->startUtc(), $period->endUtc(),
            $period->startUtc(), $period->endUtc(),
            $period->startUtc(), $period->endUtc(),
            $workspace->id,
        ]);

        return array_values(array_map(fn ($r) => [
            'channel_id' => (string) $r->id,
            'name' => (string) $r->name,
            'phone' => $r->username ?: $r->name,
            'status' => (string) $r->status,
            'service' => (int) $r->service,
            'marketing' => (int) $r->marketing,
            'utility' => (int) $r->utility,
            'fee_minor' => (int) $r->marketing * (int) ($rates['marketing'] ?? 0) + (int) $r->utility * (int) ($rates['utility'] ?? 0),
        ], $rows));
    }

    /**
     * @return array{plan: string, replies: int, price_minor: int}|null
     */
    private function upgrade(): ?array
    {
        if (! Schema::hasTable('plans')) {
            return null;
        }
        $pro = DB::table('plans')->where('key', 'pro')->first();

        return $pro ? ['plan' => 'pro', 'replies' => (int) $pro->ai_replies, 'price_minor' => (int) $pro->price_minor] : null;
    }
}
