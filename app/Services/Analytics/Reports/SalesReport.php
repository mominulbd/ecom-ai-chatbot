<?php

declare(strict_types=1);

namespace App\Services\Analytics\Reports;

use App\Models\Workspace;
use App\Services\Analytics\DailyMetrics as M;
use App\Services\Analytics\Period;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Figma 12 · Sales & attribution (36:66281): revenue / orders / AOV / lead conversion, post → comment → DM → order
 * funnel, top posts, revenue by channel, plus orders by status and COD success (requested by the brief).
 *
 * @phpstan-import-type Series from M
 */
final class SalesReport extends Report
{
    public function build(Workspace $workspace, Period $period): array
    {
        $cur = $this->series($workspace, $period);
        $old = $this->series($workspace, $period->previous());
        $ch = $period->channels;

        $revenue = M::sum($cur, 'revenue_minor', $ch);
        $orders = M::sum($cur, 'orders', $ch);
        $kept = $orders - M::sum($cur, 'orders_cancel_return', $ch);
        $prevRevenue = M::sum($old, 'revenue_minor', $ch);
        $prevOrders = M::sum($old, 'orders', $ch);
        $prevKept = $prevOrders - M::sum($old, 'orders_cancel_return', $ch);
        $storeRevenue = M::sum($cur, 'revenue_minor', [], true);
        $conv = M::sum($cur, 'conversations', $ch);
        $funnel = $this->commentFunnel($workspace, $period);

        return [
            'kpis' => [
                'revenue' => $this->kpi($revenue, $prevRevenue, 'minor', meta: ['store_share' => self::pct($revenue, $storeRevenue)]),
                'orders' => $this->kpi($orders, $prevOrders, meta: ['by_ai' => M::sum($cur, 'orders_ai', $ch)]),
                'aov' => $this->kpi($kept > 0 ? intdiv($revenue, $kept) : null, $prevKept > 0 ? intdiv($prevRevenue, $prevKept) : null, 'minor', 'abs', meta: ['neutral' => true]),
                'lead_conversion' => $this->kpi(self::pct(M::sum($cur, 'conv_ordered', $ch), $conv), self::pct(M::sum($old, 'conv_ordered', $ch), M::sum($old, 'conversations', $ch)), 'percent', 'pts'),
            ],
            'funnel' => $funnel + ['aov_minor' => $funnel['orders'] > 0 ? intdiv($funnel['revenue_minor'], $funnel['orders']) : null],
            'top_posts' => $this->topPosts($workspace, $period),
            'revenue_by_channel' => $this->revenueByChannel($cur, $ch),
            'orders_by_status' => $this->ordersByStatus($workspace, $period),
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function topPosts(Workspace $workspace, Period $period, int $limit = 5): array
    {
        [$chSql, $chBind] = self::channelSql($period, 'cm.channel_type');
        $rows = DB::select(<<<SQL
            SELECT cm.post_external_id AS post_id, max(cm.post_preview) AS preview, max(cm.post_thumbnail_url) AS thumbnail,
                   max(cm.post_permalink) AS permalink, max(cm.channel_type) AS channel, min(cm.commented_at) AS first_at,
                   count(*) AS comments, count(*) FILTER (WHERE cm.private_replied_at IS NOT NULL) AS dms,
                   count(DISTINCT o.id) AS orders
            FROM comments cm
            LEFT JOIN orders o ON o.conversation_id = cm.private_reply_conversation_id AND o.status <> 'draft' AND o.created_at >= cm.commented_at
            WHERE cm.workspace_id = ? AND cm.is_own = false AND cm.commented_at >= ? AND cm.commented_at < ?{$chSql}
            GROUP BY cm.post_external_id
            ORDER BY orders DESC, comments DESC
            LIMIT {$limit}
            SQL, [$workspace->id, $period->startUtc(), $period->endUtc(), ...$chBind]);

        // Revenue per post: orders from the DM conversations its comments opened.
        $revenue = [];
        if ($rows !== []) {
            $ids = array_map(fn ($r) => $r->post_id, $rows);
            $in = implode(',', array_fill(0, count($ids), '?'));
            foreach (DB::select(<<<SQL
                SELECT x.post_id, COALESCE(sum(o.total_minor), 0) AS revenue FROM (
                    SELECT DISTINCT cm.post_external_id AS post_id, cm.private_reply_conversation_id AS conv
                    FROM comments cm WHERE cm.workspace_id = ? AND cm.post_external_id IN ({$in}) AND cm.private_reply_conversation_id IS NOT NULL
                      AND cm.commented_at >= ? AND cm.commented_at < ?
                ) x JOIN orders o ON o.conversation_id = x.conv AND o.status NOT IN ('draft', 'cancelled', 'returned') AND o.created_at >= ?
                GROUP BY x.post_id
                SQL, [$workspace->id, ...$ids, $period->startUtc(), $period->endUtc(), $period->startUtc()]) as $r) {
                $revenue[$r->post_id] = (int) $r->revenue;
            }
        }

        return array_values(array_map(fn ($r) => [
            'post_id' => (string) $r->post_id,
            'preview' => $r->preview,
            'thumbnail_url' => $r->thumbnail,
            'permalink' => $r->permalink,
            'channel' => (string) $r->channel,
            'first_at' => CarbonImmutable::parse($r->first_at)->toIso8601String(),
            'comments' => (int) $r->comments,
            'dms' => (int) $r->dms,
            'orders' => (int) $r->orders,
            'revenue_minor' => $revenue[$r->post_id] ?? 0,
        ], $rows));
    }

    /**
     * @param  Series  $cur
     * @param  list<string>  $ch
     * @return list<array{channel: string, revenue_minor: int, share: ?float}>
     */
    private function revenueByChannel(array $cur, array $ch): array
    {
        $by = M::byChannel($cur, 'revenue_minor', $ch);
        $max = $by === [] ? 0 : max($by);
        $out = [];
        foreach (Period::CHANNELS as $channel) {
            if ($ch !== [] && ! in_array($channel, $ch, true)) {
                continue;
            }
            $out[] = ['channel' => $channel, 'revenue_minor' => $by[$channel] ?? 0, 'share' => self::pct($by[$channel] ?? 0, $max)];
        }

        return $out;
    }

    /**
     * Chat orders by status, and COD delivery success (delivered vs returned among finished COD orders).
     *
     * @return array{rows: list<array{status: string, count: int}>, total: int, cod_success: ?float, cod_delivered: int, cod_returned: int}
     */
    public function ordersByStatus(Workspace $workspace, Period $period): array
    {
        [$chSql, $chBind] = self::channelSql($period, self::ORDER_CHANNEL);
        $rows = DB::select(<<<SQL
            SELECT o.status, count(*) AS n,
                   count(*) FILTER (WHERE o.payment_method = 'cod' AND o.status = 'delivered') AS cod_ok,
                   count(*) FILTER (WHERE o.payment_method = 'cod' AND o.status = 'returned') AS cod_ret
            FROM orders o LEFT JOIN conversations c ON c.id = o.conversation_id
            WHERE o.workspace_id = ? AND o.status <> 'draft' AND o.created_at >= ? AND o.created_at < ?
              AND {$this->chat()}{$chSql}
            GROUP BY o.status
            SQL, [$workspace->id, $period->startUtc(), $period->endUtc(), ...$chBind]);

        $by = collect($rows)->keyBy('status');
        $order = ['confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'returned'];
        $ok = (int) collect($rows)->sum('cod_ok');
        $ret = (int) collect($rows)->sum('cod_ret');

        return [
            'rows' => array_map(fn ($s) => ['status' => $s, 'count' => (int) ($by->get($s)->n ?? 0)], $order),
            'total' => (int) collect($rows)->sum('n'),
            'cod_success' => self::pct($ok, $ok + $ret),
            'cod_delivered' => $ok,
            'cod_returned' => $ret,
        ];
    }

    private function chat(): string
    {
        return '('.self::ORDER_CHANNEL." <> 'manual')";
    }
}
