<?php

declare(strict_types=1);

namespace App\Services\Analytics;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Additive per-day / per-channel counters, the base of every trend chart and most KPI totals.
 *
 * `compute()` derives them live from the source tables (messages, conversations, orders, comments, ai_usage_events);
 * `analytics:rollup` stores the same numbers in `analytics_daily_metrics` for finished days, and `series()` reads the
 * rollups where a day is marked `_rolled` and computes the rest live, so small workspaces and today's data are always
 * exact while large histories stay cheap.
 *
 * Days are workspace-local calendar days (`timestamptz AT TIME ZONE <tz>`), never UTC days.
 * Channel keys: messenger | instagram | whatsapp | fb_comments | tiktok | manual (orders without a chat) | all.
 *
 * @phpstan-type Series array<string, array<string, array<string, int>>>
 */
final class DailyMetrics
{
    public const string ROLLED = '_rolled';

    /** Orders with these statuses count as revenue. */
    public const array REVENUE_EXCLUDED = ['draft', 'cancelled', 'returned'];

    /**
     * @return array<string, array<string, array<string, int>>> day => channel => metric => value
     */
    public function series(string $workspaceId, Period $period): array
    {
        $days = $period->dayKeys();
        $rolledDays = DB::table('analytics_daily_metrics')
            ->where('workspace_id', $workspaceId)
            ->where('metric', self::ROLLED)
            ->whereBetween('day', [$period->from->format('Y-m-d'), $period->to->format('Y-m-d')])
            ->pluck('day')
            ->map(fn ($d) => substr((string) $d, 0, 10))
            ->all();

        $out = array_fill_keys($days, []);

        if ($rolledDays !== []) {
            $rows = DB::table('analytics_daily_metrics')
                ->where('workspace_id', $workspaceId)
                ->whereIn('day', $rolledDays)
                ->where('metric', '!=', self::ROLLED)
                ->get(['day', 'channel', 'metric', 'value']);

            foreach ($rows as $r) {
                $day = substr((string) $r->day, 0, 10);
                $out[$day][$r->channel][$r->metric] = (int) $r->value;
            }
        }

        $missing = array_values(array_diff($days, $rolledDays));
        if ($missing !== []) {
            $live = $this->compute(
                $workspaceId,
                CarbonImmutable::parse($missing[0], $period->timezone),
                CarbonImmutable::parse($missing[array_key_last($missing)], $period->timezone),
                $period->timezone,
            );
            foreach ($missing as $day) {
                $out[$day] = $live[$day] ?? [];
            }
        }

        return $out;
    }

    /**
     * Live computation for local days $fromDay..$toDay (inclusive).
     *
     * @return array<string, array<string, array<string, int>>>
     */
    public function compute(string $workspaceId, CarbonImmutable $fromDay, CarbonImmutable $toDay, string $tz): array
    {
        $start = $fromDay->setTimezone($tz)->startOfDay()->utc();
        $end = $toDay->setTimezone($tz)->addDay()->startOfDay()->utc();
        $out = [];
        $add = function (string $day, string $channel, string $metric, int|float|string|null $value) use (&$out): void {
            $day = substr($day, 0, 10);
            $out[$day][$channel][$metric] = ($out[$day][$channel][$metric] ?? 0) + (int) $value;
        };

        // Conversations (cohort by creation day).
        $rows = DB::select(<<<'SQL'
            SELECT (c.created_at AT TIME ZONE ?)::date AS day, c.channel_type AS channel,
                   count(*) AS conversations,
                   count(*) FILTER (WHERE c.status = 'closed' AND c.handoff_at IS NULL AND NOT x.has_agent) AS ai_resolved,
                   count(*) FILTER (WHERE c.status = 'closed' AND (c.handoff_at IS NOT NULL OR x.has_agent)) AS team_resolved,
                   count(*) FILTER (WHERE c.handoff_at IS NOT NULL) AS handoffs,
                   count(*) FILTER (WHERE c.handoff_at IS NOT NULL OR x.has_agent) AS human,
                   count(*) FILTER (WHERE x.has_order) AS ordered
            FROM conversations c
            CROSS JOIN LATERAL (
                SELECT EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = c.id AND m.sender_type = 'agent') AS has_agent,
                       EXISTS (SELECT 1 FROM orders o WHERE o.conversation_id = c.id AND o.status <> 'draft') AS has_order
            ) x
            WHERE c.workspace_id = ? AND c.created_at >= ? AND c.created_at < ?
            GROUP BY 1, 2
            SQL, [$tz, $workspaceId, $start, $end]);

        foreach ($rows as $r) {
            foreach (['conversations', 'ai_resolved', 'team_resolved', 'handoffs', 'human', 'ordered'] as $m) {
                $add($r->day, $r->channel, $m === 'conversations' ? 'conversations' : 'conv_'.$m, $r->{$m});
            }
        }

        // Messages (by sent day) incl. the hour-of-day heatmap for inbound customer messages.
        $rows = DB::select(<<<'SQL'
            SELECT (m.sent_at AT TIME ZONE ?)::date AS day,
                   extract(hour FROM (m.sent_at AT TIME ZONE ?))::int AS hour,
                   c.channel_type AS channel, m.direction, m.sender_type, count(*) AS n
            FROM messages m
            JOIN conversations c ON c.id = m.conversation_id
            WHERE m.workspace_id = ? AND m.sent_at >= ? AND m.sent_at < ?
            GROUP BY 1, 2, 3, 4, 5
            SQL, [$tz, $tz, $workspaceId, $start, $end]);

        foreach ($rows as $r) {
            if ($r->direction === 'inbound') {
                $add($r->day, $r->channel, 'msg_in', $r->n);
                $add($r->day, $r->channel, 'msg_in_h'.Str::padLeft((string) $r->hour, 2, '0'), $r->n);
            } elseif ($r->sender_type === 'ai') {
                $add($r->day, $r->channel, 'msg_out_ai', $r->n);
            } elseif ($r->sender_type === 'agent') {
                $add($r->day, $r->channel, 'msg_out_agent', $r->n);
            }
        }

        // Orders (by creation day, drafts excluded). Channel = the chat's channel, else derived from the source.
        $rows = DB::select(<<<'SQL'
            SELECT (o.created_at AT TIME ZONE ?)::date AS day,
                   COALESCE(c.channel_type, CASE o.source WHEN 'comment' THEN 'fb_comments' WHEN 'manual' THEN 'manual' ELSE o.source END) AS channel,
                   count(*) AS orders,
                   COALESCE(sum(o.total_minor) FILTER (WHERE o.status NOT IN ('cancelled', 'returned')), 0) AS revenue_minor,
                   count(*) FILTER (WHERE o.status IN ('cancelled', 'returned')) AS cancel_return,
                   count(*) FILTER (WHERE o.created_by_type = 'ai') AS by_ai
            FROM orders o
            LEFT JOIN conversations c ON c.id = o.conversation_id
            WHERE o.workspace_id = ? AND o.status <> 'draft' AND o.created_at >= ? AND o.created_at < ?
            GROUP BY 1, 2
            SQL, [$tz, $workspaceId, $start, $end]);

        foreach ($rows as $r) {
            $add($r->day, $r->channel, 'orders', $r->orders);
            $add($r->day, $r->channel, 'revenue_minor', $r->revenue_minor);
            $add($r->day, $r->channel, 'orders_cancel_return', $r->cancel_return);
            $add($r->day, $r->channel, 'orders_ai', $r->by_ai);
        }

        // Public comments on posts (not the page's own).
        $rows = DB::select(<<<'SQL'
            SELECT (cm.commented_at AT TIME ZONE ?)::date AS day, cm.channel_type AS channel,
                   count(*) AS comments, count(*) FILTER (WHERE cm.private_replied_at IS NOT NULL) AS dms
            FROM comments cm
            WHERE cm.workspace_id = ? AND cm.is_own = false AND cm.commented_at >= ? AND cm.commented_at < ?
            GROUP BY 1, 2
            SQL, [$tz, $workspaceId, $start, $end]);

        foreach ($rows as $r) {
            $add($r->day, $r->channel, 'comments', $r->comments);
            $add($r->day, $r->channel, 'comments_dm', $r->dms);
        }

        // AI usage (no channel dimension).
        $rows = DB::select(<<<'SQL'
            SELECT (u.created_at AT TIME ZONE ?)::date AS day,
                   count(*) AS calls,
                   count(*) FILTER (WHERE u.is_reply AND u.success) AS replies,
                   COALESCE(sum(u.cost_usd_micros), 0) AS cost,
                   COALESCE(sum(u.input_tokens), 0) AS tin,
                   COALESCE(sum(u.output_tokens), 0) AS tout
            FROM ai_usage_events u
            WHERE u.workspace_id = ? AND u.created_at >= ? AND u.created_at < ?
            GROUP BY 1
            SQL, [$tz, $workspaceId, $start, $end]);

        foreach ($rows as $r) {
            $add($r->day, 'all', 'ai_calls', $r->calls);
            $add($r->day, 'all', 'ai_replies', $r->replies);
            $add($r->day, 'all', 'ai_cost_usd_micros', $r->cost);
            $add($r->day, 'all', 'ai_tokens_in', $r->tin);
            $add($r->day, 'all', 'ai_tokens_out', $r->tout);
        }

        return $out;
    }

    /**
     * Sum one metric over a series, restricted to the period's channels (and never counting `manual` unless asked).
     *
     * @param  array<string, array<string, array<string, int>>>  $series
     * @param  list<string>  $channels  empty = every chat channel
     */
    public static function sum(array $series, string $metric, array $channels = [], bool $includeManual = false): int
    {
        $total = 0;
        foreach ($series as $byChannel) {
            foreach ($byChannel as $channel => $metrics) {
                if (! self::channelMatches($channel, $channels, $includeManual)) {
                    continue;
                }
                $total += $metrics[$metric] ?? 0;
            }
        }

        return $total;
    }

    /**
     * Per-day values of one metric.
     *
     * @param  array<string, array<string, array<string, int>>>  $series
     * @param  list<string>  $channels
     * @return array<string, int>
     */
    public static function daily(array $series, string $metric, array $channels = []): array
    {
        $out = [];
        foreach ($series as $day => $byChannel) {
            $out[$day] = self::sum([$day => $byChannel], $metric, $channels);
        }

        return $out;
    }

    /**
     * @param  array<string, array<string, array<string, int>>>  $series
     * @param  list<string>  $channels
     * @return array<string, int> channel => value
     */
    public static function byChannel(array $series, string $metric, array $channels = []): array
    {
        $out = [];
        foreach ($series as $byChannel) {
            foreach ($byChannel as $channel => $metrics) {
                if ($channel === 'all' || ! self::channelMatches($channel, $channels, false)) {
                    continue;
                }
                $out[$channel] = ($out[$channel] ?? 0) + ($metrics[$metric] ?? 0);
            }
        }

        return $out;
    }

    /**
     * @param  list<string>  $channels
     */
    public static function channelMatches(string $channel, array $channels, bool $includeManual): bool
    {
        if ($channel === 'all') {
            return true;
        }
        if ($channel === 'manual') {
            return $includeManual;
        }

        return $channels === [] || in_array($channel, $channels, true);
    }
}
