<?php

declare(strict_types=1);

namespace App\Services\Analytics\Reports;

use App\Models\Workspace;
use App\Services\Analytics\ConversationFacts;
use App\Services\Analytics\DailyMetrics as M;
use App\Services\Analytics\Period;
use Illuminate\Support\Facades\DB;

/**
 * Figma 12 · Overview (35:5786): 8 KPIs, daily conversations vs previous period, channel mix, busy-hours heatmap,
 * comment → order funnel, top products from chat and rule-based AI suggestions.
 *
 * @phpstan-import-type Series from M
 * @phpstan-import-type Fact from ConversationFacts
 */
final class OverviewReport extends Report
{
    public function build(Workspace $workspace, Period $period): array
    {
        $prev = $period->previous();
        $cur = $this->series($workspace, $period);
        $old = $this->series($workspace, $prev);
        $ch = $period->channels;

        $facts = $this->facts->for($workspace->id, $period);
        $prevFacts = $this->facts->for($workspace->id, $prev);

        $heatmap = $this->heatmap($cur, $period);
        $products = $this->topProducts($workspace, $period);

        return [
            'kpis' => $this->kpis($workspace, $period, $cur, $old, $facts, $prevFacts),
            'daily' => $this->daily($cur, $old, $ch),
            'annotation' => $this->annotation(M::daily($cur, 'conversations', $ch)),
            'channel_mix' => $this->channelMix($cur, $ch),
            'heatmap' => $heatmap,
            'funnel' => $this->commentFunnel($workspace, $period),
            'top_products' => $products,
            'insights' => $this->insights($workspace, $period, $products, $heatmap),
            'links' => [
                'products' => self::link('commerce.products.index'),
                'sales' => self::link('analytics.show', ['section' => 'sales']),
            ],
        ];
    }

    /**
     * @param  Series  $cur
     * @param  Series  $old
     * @param  list<Fact>  $facts
     * @param  list<Fact>  $prevFacts
     * @return array<string, array<string, mixed>>
     */
    public function kpis(Workspace $workspace, Period $period, array $cur, array $old, array $facts, array $prevFacts): array
    {
        $ch = $period->channels;
        $conv = M::sum($cur, 'conversations', $ch);
        $convPrev = M::sum($old, 'conversations', $ch);
        $aiRes = M::sum($cur, 'conv_ai_resolved', $ch);
        $orders = M::sum($cur, 'orders', $ch);
        $ordersPrev = M::sum($old, 'orders', $ch);
        $revenue = M::sum($cur, 'revenue_minor', $ch);
        $revenuePrev = M::sum($old, 'revenue_minor', $ch);
        $cancelled = M::sum($cur, 'orders_cancel_return', $ch);
        $human = M::sum($cur, 'conv_human', $ch);
        $csat = $this->csat($workspace, $period);
        $csatPrev = $this->csat($workspace, $period->previous());
        $feedback = $this->aiFeedback($workspace, $period);
        $kept = $orders - $cancelled;

        return [
            'conversations' => $this->kpi($conv, $convPrev, meta: ['previous_count' => $convPrev]),
            'ai_resolution' => $this->kpi(self::pct($aiRes, $conv), self::pct(M::sum($old, 'conv_ai_resolved', $ch), $convPrev), 'percent', 'pts', meta: ['ai_resolved' => $aiRes]),
            'chat_orders' => $this->kpi($orders, $ordersPrev, meta: ['lead_conversion' => self::pct(M::sum($cur, 'conv_ordered', $ch), $conv)]),
            'chat_revenue' => $this->kpi($revenue, $revenuePrev, 'minor', meta: ['aov_minor' => $kept > 0 ? intdiv($revenue, $kept) : null]),
            'first_response' => $this->kpi(
                ConversationFacts::median(array_column($facts, 'frt')),
                ConversationFacts::median(array_column($prevFacts, 'frt')),
                'seconds', 'abs', true,
                ['human' => ConversationFacts::median(array_column($facts, 'frt_human')), 'ai' => ConversationFacts::median(array_column($facts, 'frt_ai'))],
            ),
            'human_handled' => $this->kpi($human, M::sum($old, 'conv_human', $ch), meta: ['handoff_rate' => self::pct(M::sum($cur, 'conv_handoffs', $ch), $conv), 'neutral' => true]),
            'csat' => $this->kpi($csat['avg'], $csatPrev['avg'], 'rating', 'abs', meta: [
                'ratings' => $csat['count'],
                'dislike_rate' => self::pct($feedback['dislikes'], $feedback['likes'] + $feedback['dislikes']),
            ]),
            'cancel_return' => $this->kpi(self::pct($cancelled, $orders), self::pct(M::sum($old, 'orders_cancel_return', $ch), $ordersPrev), 'percent', 'pts', true, ['count' => $cancelled]),
        ];
    }

    /**
     * @param  Series  $cur
     * @param  Series  $old
     * @param  list<string>  $ch
     * @return list<array{date: string, current: int, previous: int, previous_date: string}>
     */
    private function daily(array $cur, array $old, array $ch): array
    {
        $a = M::daily($cur, 'conversations', $ch);
        $b = array_values(M::daily($old, 'conversations', $ch));
        $bDates = array_keys(M::daily($old, 'conversations', $ch));
        $out = [];
        $i = 0;
        foreach ($a as $day => $value) {
            $out[] = ['date' => $day, 'current' => $value, 'previous' => $b[$i] ?? 0, 'previous_date' => $bDates[$i] ?? $day];
            $i++;
        }

        return $out;
    }

    /**
     * The biggest single-day jump (≥ 20 % over the day before, at least 10 conversations).
     *
     * @param  array<string, int>  $daily
     * @return array{date: string, pct: float}|null
     */
    private function annotation(array $daily): ?array
    {
        $best = null;
        $prevValue = null;
        foreach ($daily as $day => $value) {
            if ($prevValue !== null && $prevValue >= 5 && $value >= 10) {
                $pct = ($value - $prevValue) / $prevValue * 100;
                if ($pct >= 20 && ($best === null || $pct > $best['pct'])) {
                    $best = ['date' => $day, 'pct' => round($pct, 0)];
                }
            }
            $prevValue = $value;
        }

        return $best;
    }

    /**
     * Conversations (DM channels) plus public comment threads (Facebook / TikTok comments), per channel.
     *
     * @param  Series  $cur
     * @param  list<string>  $ch
     * @return list<array{channel: string, value: int, share: ?float}>
     */
    private function channelMix(array $cur, array $ch): array
    {
        $conv = M::byChannel($cur, 'conversations', $ch);
        $comments = M::byChannel($cur, 'comments', $ch);
        $values = [];
        foreach (Period::CHANNELS as $channel) {
            if ($ch !== [] && ! in_array($channel, $ch, true)) {
                continue;
            }
            $values[$channel] = ($conv[$channel] ?? 0) + (in_array($channel, ['fb_comments', 'tiktok'], true) ? ($comments[$channel] ?? 0) : 0);
        }
        $total = array_sum($values);

        return array_map(
            fn (string $channel, int $value) => ['channel' => $channel, 'value' => $value, 'share' => self::pct($value, $total)],
            array_keys($values),
            $values,
        );
    }

    /**
     * Products sold in chat orders: orders, revenue, conversion from product questions, daily order sparkline.
     *
     * @return list<array<string, mixed>>
     */
    public function topProducts(Workspace $workspace, Period $period, int $limit = 5): array
    {
        $tz = $period->timezone;
        [$chSql, $chBind] = self::channelSql($period, self::ORDER_CHANNEL);
        $rows = DB::select(<<<SQL
            SELECT oi.product_id, max(oi.product_name) AS name, count(DISTINCT o.id) AS orders,
                   COALESCE(sum(oi.line_total_minor) FILTER (WHERE o.status NOT IN ('cancelled', 'returned')), 0) AS revenue
            FROM order_items oi
            JOIN orders o ON o.id = oi.order_id
            LEFT JOIN conversations c ON c.id = o.conversation_id
            WHERE o.workspace_id = ? AND o.status <> 'draft' AND o.created_at >= ? AND o.created_at < ?
              AND oi.product_id IS NOT NULL AND {$this->chatOrder()}{$chSql}
            GROUP BY oi.product_id
            ORDER BY revenue DESC, orders DESC
            LIMIT {$limit}
            SQL, [$workspace->id, $period->startUtc(), $period->endUtc(), ...$chBind]);

        if ($rows === []) {
            return [];
        }

        $ids = array_map(fn ($r) => $r->product_id, $rows);
        $in = implode(',', array_fill(0, count($ids), '?'));

        $info = collect(DB::select(<<<SQL
            SELECT p.id, p.name,
                   (SELECT v.sku FROM product_variants v WHERE v.product_id = p.id AND v.deleted_at IS NULL ORDER BY v.is_default DESC, v.position LIMIT 1) AS sku,
                   (SELECT COALESCE(sum(v.stock_qty), 0) FROM product_variants v WHERE v.product_id = p.id AND v.deleted_at IS NULL) AS stock,
                   (SELECT i.url FROM product_images i WHERE i.product_id = p.id ORDER BY i.position LIMIT 1) AS image
            FROM products p WHERE p.workspace_id = ? AND p.id IN ({$in})
            SQL, [$workspace->id, ...$ids]))->keyBy('id');

        // Product questions: conversations whose AI replies cited the product (ai_meta.sources[].kind = product).
        $inquiries = collect(DB::select(<<<SQL
            SELECT s->>'id' AS product_id, count(DISTINCT m.conversation_id) AS n
            FROM messages m CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(m.ai_meta->'sources') = 'array' THEN m.ai_meta->'sources' ELSE '[]'::jsonb END) s
            WHERE m.workspace_id = ? AND m.sender_type = 'ai' AND m.sent_at >= ? AND m.sent_at < ?
              AND s->>'kind' = 'product' AND s->>'id' IN ({$in})
            GROUP BY 1
            SQL, [$workspace->id, $period->startUtc(), $period->endUtc(), ...$ids]))->pluck('n', 'product_id');

        $spark = [];
        foreach (DB::select(<<<SQL
            SELECT oi.product_id, (o.created_at AT TIME ZONE ?)::date AS day, count(DISTINCT o.id) AS n
            FROM order_items oi JOIN orders o ON o.id = oi.order_id LEFT JOIN conversations c ON c.id = o.conversation_id
            WHERE o.workspace_id = ? AND o.status <> 'draft' AND o.created_at >= ? AND o.created_at < ?
              AND oi.product_id IN ({$in}) AND {$this->chatOrder()}{$chSql}
            GROUP BY 1, 2
            SQL, [$tz, $workspace->id, $period->startUtc(), $period->endUtc(), ...$ids, ...$chBind]) as $r) {
            $spark[$r->product_id][substr((string) $r->day, 0, 10)] = (int) $r->n;
        }

        $days = $period->dayKeys();

        return array_values(array_map(function ($r) use ($info, $inquiries, $spark, $days) {
            $p = $info->get($r->product_id);
            $asked = (int) ($inquiries[$r->product_id] ?? 0);
            $orders = (int) $r->orders;
            $series = array_map(fn ($d) => $spark[$r->product_id][$d] ?? 0, $days);

            return [
                'product_id' => (string) $r->product_id,
                'name' => $p->name ?? $r->name,
                'sku' => $p->sku ?? null,
                'stock' => $p === null ? null : (int) $p->stock,
                'image_url' => $p->image ?? null,
                'orders' => $orders,
                'revenue_minor' => (int) $r->revenue,
                'inquiries' => $asked,
                'conversion' => $asked > 0 ? min(100.0, self::pct($orders, $asked) ?? 0.0) : null,
                'sparkline' => self::bucket($series, 10),
                'trend' => self::trend($series),
            ];
        }, $rows));
    }

    /**
     * Rule-based suggestions (max 3): low stock on a best seller, a district with high returns, the busiest slot.
     *
     * @param  list<array<string, mixed>>  $products
     * @param  array<string, mixed>  $heatmap
     * @return list<array{key: string, params: array<string, mixed>, href: ?string}>
     */
    private function insights(Workspace $workspace, Period $period, array $products, array $heatmap): array
    {
        $out = [];

        foreach ($products as $p) {
            if ($p['stock'] !== null && $p['stock'] <= 10) {
                $out[] = ['key' => 'low_stock', 'params' => ['name' => $p['name'], 'stock' => $p['stock'], 'orders' => $p['orders'], 'days' => $period->days()], 'href' => self::link('commerce.products.index')];
                break;
            }
        }

        $districts = DB::select(<<<'SQL'
            SELECT o.district, count(*) AS n, count(*) FILTER (WHERE o.status IN ('cancelled', 'returned')) AS bad
            FROM orders o
            WHERE o.workspace_id = ? AND o.status <> 'draft' AND o.created_at >= ? AND o.created_at < ? AND o.district IS NOT NULL
            GROUP BY o.district HAVING count(*) >= 5
            SQL, [$workspace->id, $period->startUtc(), $period->endUtc()]);
        $total = array_sum(array_map(fn ($r) => (int) $r->n, $districts));
        $bad = array_sum(array_map(fn ($r) => (int) $r->bad, $districts));
        $worst = null;
        foreach ($districts as $r) {
            $rate = $r->bad / $r->n * 100;
            if ($rate > 0 && ($worst === null || $rate > $worst['rate'])) {
                $worst = ['district' => $r->district, 'rate' => round($rate, 1)];
            }
        }
        if ($worst !== null && $total > 0 && $worst['rate'] > $bad / $total * 100) {
            $out[] = ['key' => 'returns_district', 'params' => $worst, 'href' => self::link('commerce.delivery-zones.index')];
        }

        if (($heatmap['busiest'] ?? null) !== null) {
            $out[] = ['key' => 'busiest', 'params' => $heatmap['busiest'], 'href' => self::link('workspace.team.index')];
        }

        return array_slice($out, 0, 3);
    }

    /** SQL condition: the order came from a chat (has a conversation or a chat source). */
    protected function chatOrder(): string
    {
        return '('.self::ORDER_CHANNEL." <> 'manual')";
    }

    /**
     * Downsample a daily series to at most $n points (sums per bucket).
     *
     * @param  list<int>  $values
     * @return list<int>
     */
    public static function bucket(array $values, int $n): array
    {
        $count = count($values);
        if ($count <= $n) {
            return $values;
        }
        $out = [];
        $size = $count / $n;
        for ($i = 0; $i < $n; $i++) {
            $out[] = array_sum(array_slice($values, (int) floor($i * $size), (int) (floor(($i + 1) * $size) - floor($i * $size))));
        }

        return $out;
    }

    /**
     * @param  list<int>  $values
     */
    public static function trend(array $values): string
    {
        $half = intdiv(count($values), 2);
        $a = array_sum(array_slice($values, 0, $half));
        $b = array_sum(array_slice($values, $half));

        return $b > $a ? 'up' : ($b < $a ? 'down' : 'flat');
    }
}
