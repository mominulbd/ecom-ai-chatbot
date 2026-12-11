<?php

declare(strict_types=1);

namespace App\Services\Analytics\Reports;

use App\Models\Workspace;
use App\Services\Analytics\ConversationFacts;
use App\Services\Analytics\DailyMetrics;
use App\Services\Analytics\Period;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

/**
 * Shared helpers for the analytics report sections. Every section returns plain arrays of numbers / ids / ISO dates;
 * all formatting (digits, ৳, durations) happens in the client so BN and EN render from the same payload.
 */
abstract class Report
{
    /** @var array<string, array<string, array<string, array<string, int>>>> */
    private array $seriesCache = [];

    public function __construct(
        protected readonly DailyMetrics $metrics,
        protected readonly ConversationFacts $facts,
    ) {}

    /**
     * @return array<string, mixed>
     */
    abstract public function build(Workspace $workspace, Period $period): array;

    /**
     * @return array<string, array<string, array<string, int>>>
     */
    protected function series(Workspace $workspace, Period $period): array
    {
        $key = $period->from->toDateString().'|'.$period->to->toDateString();

        return $this->seriesCache[$key] ??= $this->metrics->series((string) $workspace->id, $period);
    }

    /**
     * KPI payload: the client renders value + delta according to `unit` and `delta_kind`.
     *
     * @param  'count'|'percent'|'minor'|'seconds'|'rating'|'decimal'  $unit
     * @param  'pct'|'pts'|'abs'  $deltaKind
     * @param  array<string, mixed>  $meta
     * @return array<string, mixed>
     */
    protected function kpi(int|float|null $value, int|float|null $previous, string $unit = 'count', string $deltaKind = 'pct', bool $lowerIsBetter = false, array $meta = []): array
    {
        $delta = null;
        if ($value !== null && $previous !== null) {
            $delta = match ($deltaKind) {
                'pct' => $previous != 0 ? round(($value - $previous) / abs($previous) * 100, 1) : null,
                default => round($value - $previous, 2),
            };
        }

        return [
            'value' => $value === null ? null : (is_float($value) ? round($value, 2) : $value),
            'previous' => $previous === null ? null : (is_float($previous) ? round($previous, 2) : $previous),
            'delta' => $delta,
            'delta_kind' => $deltaKind,
            'unit' => $unit,
            'lower_is_better' => $lowerIsBetter,
            'meta' => $meta,
        ];
    }

    protected static function pct(int|float|null $part, int|float|null $whole): ?float
    {
        if ($part === null || ! $whole) {
            return null;
        }

        return round($part / $whole * 100, 1);
    }

    /**
     * URL of a named route when that route exists (other domains' pages may not be built yet).
     *
     * @param  array<string, mixed>  $params
     */
    protected static function link(string $name, array $params = []): ?string
    {
        return Route::has($name) ? route($name, $params, false) : null;
    }

    /**
     * SQL fragment + bindings restricting `$column` to the period's channels.
     *
     * @return array{0: string, 1: list<string>}
     */
    protected static function channelSql(Period $period, string $column): array
    {
        if (! $period->filtersChannel()) {
            return ['', []];
        }

        return [' AND '.$column.' IN ('.implode(',', array_fill(0, count($period->channels), '?')).')', $period->channels];
    }

    /** SQL expression for an order's chat channel (null/`manual` for orders that did not come from a chat). */
    protected const string ORDER_CHANNEL = "COALESCE(c.channel_type, CASE o.source WHEN 'comment' THEN 'fb_comments' WHEN 'manual' THEN 'manual' ELSE o.source END)";

    /** Weekdays in display order (Bangladesh week starts on Saturday); values are ISO day numbers (Mon=1 … Sun=7). */
    public const array WEEK = [6, 7, 1, 2, 3, 4, 5];

    /**
     * Inbound customer messages by local weekday × hour, with averages per occurrence of that weekday in the period.
     *
     * @param  array<string, array<string, array<string, int>>>  $series
     * @return array{cells: list<array{weekday: int, hour: int, total: int, avg: float}>, max: float, busiest: ?array{weekday: int, hour: int, avg: float}, lunch: ?array{hour: int, avg: float}, evening: ?array{hour: int, avg: float}}
     */
    protected function heatmap(array $series, Period $period): array
    {
        $totals = [];
        $occurrences = [];
        foreach ($series as $day => $byChannel) {
            $iso = (int) CarbonImmutable::parse($day, $period->timezone)->isoWeekday();
            $occurrences[$iso] = ($occurrences[$iso] ?? 0) + 1;
            for ($h = 0; $h < 24; $h++) {
                $metric = 'msg_in_h'.str_pad((string) $h, 2, '0', STR_PAD_LEFT);
                $totals[$iso][$h] = ($totals[$iso][$h] ?? 0) + DailyMetrics::sum([$day => $byChannel], $metric, $period->channels);
            }
        }

        $cells = [];
        $max = 0.0;
        $busiest = null;
        $byHour = array_fill(0, 24, 0.0);
        $days = max(1, count($series));
        foreach (self::WEEK as $iso) {
            for ($h = 0; $h < 24; $h++) {
                $total = $totals[$iso][$h] ?? 0;
                $avg = round($total / max(1, $occurrences[$iso] ?? 1), 1);
                $cells[] = ['weekday' => $iso, 'hour' => $h, 'total' => $total, 'avg' => $avg];
                $byHour[$h] += $total;
                if ($avg > $max) {
                    $max = $avg;
                    $busiest = ['weekday' => $iso, 'hour' => $h, 'avg' => $avg];
                }
            }
        }

        $peakIn = static function (array $hours) use ($byHour, $days): ?array {
            $best = null;
            foreach ($hours as $h) {
                if ($byHour[$h] > 0 && ($best === null || $byHour[$h] > $byHour[$best])) {
                    $best = $h;
                }
            }

            return $best === null ? null : ['hour' => $best, 'avg' => round($byHour[$best] / $days, 1)];
        };

        return [
            'cells' => $cells,
            'max' => $max,
            'busiest' => $busiest,
            'lunch' => $peakIn([12, 13, 14, 15]),
            'evening' => $peakIn([18, 19, 20, 21, 22, 23]),
        ];
    }

    /**
     * Post → comment → auto-DM → DM reply → order → revenue, for Facebook / Instagram comments in the period.
     *
     * @return array{posts: int, comments: int, dms: int, replies: int, orders: int, revenue_minor: int}
     */
    protected function commentFunnel(Workspace $workspace, Period $period): array
    {
        [$chSql, $chBind] = self::channelSql($period, 'cm.channel_type');
        $base = [$workspace->id, $period->startUtc(), $period->endUtc(), ...$chBind];

        $row = DB::selectOne(<<<SQL
            SELECT count(DISTINCT cm.post_external_id) AS posts, count(*) AS comments,
                   count(*) FILTER (WHERE cm.private_replied_at IS NOT NULL) AS dms,
                   count(*) FILTER (WHERE cm.private_replied_at IS NOT NULL AND EXISTS (
                       SELECT 1 FROM messages m WHERE m.conversation_id = cm.private_reply_conversation_id
                         AND m.direction = 'inbound' AND m.sent_at > cm.private_replied_at)) AS replies
            FROM comments cm
            WHERE cm.workspace_id = ? AND cm.is_own = false AND cm.commented_at >= ? AND cm.commented_at < ?{$chSql}
            SQL, $base);

        $orders = DB::selectOne(<<<SQL
            SELECT count(*) AS orders, COALESCE(sum(o.total_minor) FILTER (WHERE o.status NOT IN ('cancelled', 'returned')), 0) AS revenue
            FROM orders o
            WHERE o.workspace_id = ? AND o.status <> 'draft' AND o.created_at >= ?
              AND o.conversation_id IN (
                SELECT cm.private_reply_conversation_id FROM comments cm
                WHERE cm.workspace_id = ? AND cm.is_own = false AND cm.private_reply_conversation_id IS NOT NULL
                  AND cm.commented_at >= ? AND cm.commented_at < ?{$chSql})
            SQL, [$workspace->id, $period->startUtc(), ...$base]);

        return [
            'posts' => (int) $row->posts,
            'comments' => (int) $row->comments,
            'dms' => (int) $row->dms,
            'replies' => (int) $row->replies,
            'orders' => (int) $orders->orders,
            'revenue_minor' => (int) $orders->revenue,
        ];
    }

    /**
     * Mean 1-5 CSAT rating and count for the conversations created in the period.
     *
     * @return array{avg: ?float, count: int}
     */
    protected function csat(Workspace $workspace, Period $period, ?bool $team = null, ?string $userId = null): array
    {
        [$chSql, $chBind] = self::channelSql($period, 'c.channel_type');
        $extra = match (true) {
            $userId !== null => ' AND r.user_id = ?',
            $team === true => ' AND r.user_id IS NOT NULL',
            $team === false => ' AND r.user_id IS NULL',
            default => '',
        };
        $bind = [$workspace->id, $period->startUtc(), $period->endUtc(), ...$chBind];
        if ($userId !== null) {
            $bind[] = $userId;
        }

        $row = DB::selectOne(<<<SQL
            SELECT avg(r.rating) AS avg, count(*) AS n
            FROM analytics_csat_ratings r JOIN conversations c ON c.id = r.conversation_id
            WHERE r.workspace_id = ? AND r.created_at >= ? AND r.created_at < ?{$chSql}{$extra}
            SQL, $bind);

        return ['avg' => $row->avg === null ? null : round((float) $row->avg, 1), 'count' => (int) $row->n];
    }

    /**
     * Like / dislike feedback left on AI replies (`messages.ai_meta.feedback` = like | dislike).
     *
     * @return array{likes: int, dislikes: int}
     */
    protected function aiFeedback(Workspace $workspace, Period $period): array
    {
        [$chSql, $chBind] = self::channelSql($period, 'c.channel_type');
        $row = DB::selectOne(<<<SQL
            SELECT count(*) FILTER (WHERE m.ai_meta->>'feedback' = 'like') AS likes,
                   count(*) FILTER (WHERE m.ai_meta->>'feedback' = 'dislike') AS dislikes
            FROM messages m JOIN conversations c ON c.id = m.conversation_id
            WHERE m.workspace_id = ? AND m.sender_type = 'ai' AND m.sent_at >= ? AND m.sent_at < ?
              AND m.ai_meta->>'feedback' IS NOT NULL{$chSql}
            SQL, [$workspace->id, $period->startUtc(), $period->endUtc(), ...$chBind]);

        return ['likes' => (int) $row->likes, 'dislikes' => (int) $row->dislikes];
    }
}
