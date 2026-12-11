<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Dashboard;

use App\Models\Workspace;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Home dashboard read model (Figma 03 Dashboard). Read-only aggregate queries on the other domains' tables,
 * always filtered by `workspace_id` explicitly (raw query builder, so the tenant scope does not apply).
 *
 * Definitions (ported from the legacy L1 HomeService):
 * - conversations: distinct conversations with at least one inbound customer message in the period
 * - AI handled: of those, the ones with an AI reply and no human (agent) message in the period
 * - human handled: the ones with an agent message in the period
 * - first response: median seconds from a conversation's first inbound message in the period to the next outbound
 * - orders from chat: non-draft, non-cancelled orders linked to a conversation or created from a chat source
 * - waiting on human: open conversations in human mode whose last message is from the customer
 *
 * @phpstan-type Dashboard array{
 *     range: string,
 *     period: array{from: string, to: string, days: int},
 *     has_activity: bool,
 *     kpis: array<string, array<string, mixed>|null>,
 *     trend: list<array{date: string, ai: int, human: int}>,
 *     trend_summary: array<string, mixed>,
 *     usage: array<string, mixed>,
 *     channels: array{rows: list<array<string, mixed>>, total: array<string, mixed>},
 *     channel_health: list<array<string, mixed>>,
 *     automations: list<array<string, mixed>>,
 *     handoff_reasons: array{total: int, reasons: list<array{reason: string, count: int}>},
 *     waiting: array{count: int, items: list<array<string, mixed>>},
 *     recent_orders: list<array<string, mixed>>,
 *     insights: list<array{key: string, params: array<string, mixed>, href: string}>,
 * }
 * @phpstan-type Setup array{steps: list<array{key: string, done: bool, optional: bool, minutes: int, href: string, tutorial_slug: string|null}>, completed: int, total: int, ai_replies: array{used: int, limit: int}}
 */
final class BuildDashboard
{
    public const array RANGES = ['today' => 1, '7d' => 7, '30d' => 30];

    /** Chat order sources (orders.source). */
    private const array CHAT_SOURCES = ['messenger', 'instagram', 'whatsapp', 'comment', 'ai', 'chat'];

    /**
     * Fallback monthly AI-reply allowance per plan when the billing module does not provide `usage`.
     */
    private const array PLAN_REPLY_LIMITS = ['pilot' => 500, 'free' => 100, 'starter' => 1000, 'growth' => 5000, 'pro' => 15000];

    private Workspace $ws;

    private string $tz;

    /**
     * @return Dashboard
     */
    public function handle(Workspace $workspace, string $range = '7d'): array
    {
        $this->ws = $workspace;
        $this->tz = $workspace->timezone ?: 'Asia/Dhaka';
        $days = self::RANGES[$range] ?? 7;

        $today = CarbonImmutable::now($this->tz)->startOfDay();
        $from = $today->subDays($days - 1);
        $to = $today->addDay();
        $prevFrom = $from->subDays($days);
        $seriesDays = max($days, 7);
        $seriesFrom = $today->subDays($seriesDays - 1);

        $current = $this->conversationStats($from, $to);
        $previous = $this->conversationStats($prevFrom, $from);
        $orders = $this->orderStats($from, $to);
        $prevOrders = $this->orderStats($prevFrom, $from);
        $frt = $this->medianFirstResponse($from, $to);
        $prevFrt = $this->medianFirstResponse($prevFrom, $from);
        $trend = $this->trend($seriesFrom, $to);

        $channels = $this->channelPerformance($from, $to);
        $handoffs = $this->handoffReasons($from, $to);
        $summary = $this->trendSummary($trend, $current, $previous, $from, $to);

        return [
            'range' => array_key_exists($range, self::RANGES) ? $range : '7d',
            'period' => ['from' => $from->toDateString(), 'to' => $today->toDateString(), 'days' => $days],
            'has_activity' => $current['total'] > 0 || $orders['count'] > 0 || $this->hasAnyConversation(),
            'kpis' => [
                'conversations' => $this->kpi($current['total'], $previous['total']),
                'ai_handled_pct' => $this->kpiPoints($current['ai_pct'], $previous['total'] > 0 ? $previous['ai_pct'] : null, ['ai_count' => $current['ai']]),
                'human_handled' => $this->kpi($current['human'], $previous['human']),
                'first_response_sec' => $this->kpi($frt, $prevFrt),
                'orders' => $this->kpi($orders['count'], $prevOrders['count']),
                'revenue_minor' => $this->kpi($orders['revenue'], $prevOrders['revenue'], [
                    'avg_order_minor' => $orders['count'] > 0 ? intdiv($orders['revenue'], $orders['count']) : 0,
                ]),
                'lead_conversion_pct' => $this->kpiPoints(
                    $this->pct($orders['count'], $current['total']),
                    $previous['total'] > 0 ? $this->pct($prevOrders['count'], $previous['total']) : null,
                    ['orders' => $orders['count'], 'conversations' => $current['total']],
                ),
                // CSAT is not collected in L1.
                'csat' => null,
            ],
            'trend' => $trend,
            'trend_summary' => $summary,
            'usage' => $this->usage($today),
            'channels' => $channels,
            'channel_health' => $this->channelHealth(),
            'automations' => $this->automations($from, $to),
            'handoff_reasons' => $handoffs,
            'waiting' => $this->waiting(),
            'recent_orders' => $this->recentOrders(),
            'insights' => $this->insights($from, $to, $channels, $handoffs, $summary),
        ];
    }

    /**
     * Setup checklist (Figma 33:97930). Kept separate so it is cheap to load eagerly.
     *
     * @return Setup
     */
    public function setup(Workspace $workspace): array
    {
        $id = $workspace->getKey();
        $exists = fn (string $table, ?\Closure $where = null): bool => DB::table($table)
            ->where('workspace_id', $id)
            ->when($where, $where)
            ->exists();

        $live = fn ($q) => $q->whereNull('disconnected_at');

        $done = [
            'business' => filled($workspace->business_type) || filled($workspace->phone),
            'connect_facebook' => $exists('channels', fn ($q) => $live($q)->whereIn('type', ['messenger', 'fb_comments'])),
            'connect_instagram' => $exists('channels', fn ($q) => $live($q)->where('type', 'instagram')),
            'connect_whatsapp' => $exists('channels', fn ($q) => $live($q)->where('type', 'whatsapp')),
            'add_products' => $exists('products', fn ($q) => $q->whereNull('deleted_at')),
            'delivery_zones' => $exists('delivery_zones'),
            'ai_persona' => $exists('ai_settings', fn ($q) => $q->whereNotNull('updated_by')),
            'knowledge' => $exists('knowledge_items') || $exists('knowledge_documents'),
            'test_ai' => DB::table('ai_usage_events')->where('workspace_id', $id)->where('purpose', 'test_lab')->exists(),
            'invite_team' => DB::table('workspace_user')->where('workspace_id', $id)->count() > 1
                || $exists('invitations', fn ($q) => $q->whereIn('status', ['pending', 'accepted'])),
        ];

        $meta = [
            'business' => [2, '/settings', 'intro-2-minutes', false],
            'connect_facebook' => [3, '/channels', 'connect-facebook-page', false],
            'connect_instagram' => [3, '/channels', 'connect-instagram', true],
            'connect_whatsapp' => [8, '/channels', 'connect-whatsapp-coexistence', true],
            'add_products' => [5, '/products', 'add-products', false],
            'delivery_zones' => [2, '/settings', 'delivery-zones', false],
            'ai_persona' => [3, '/ai/persona', 'ai-persona-test-lab', false],
            'knowledge' => [5, '/ai/knowledge', 'ai-persona-test-lab', false],
            'test_ai' => [4, '/ai/test-lab', 'ai-persona-test-lab', false],
            'invite_team' => [2, '/team', 'team-inbox', true],
        ];

        $published = DB::table('tutorials')->where('status', 'published')
            ->whereIn('slug', array_unique(array_column($meta, 2)))
            ->pluck('slug')->all();

        $steps = [];
        foreach ($meta as $key => [$minutes, $href, $slug, $optional]) {
            $steps[] = [
                'key' => $key,
                'done' => $done[$key],
                'optional' => $optional,
                'minutes' => $minutes,
                'href' => $href,
                'tutorial_slug' => in_array($slug, $published, true) ? $slug : null,
            ];
        }

        $monthStart = CarbonImmutable::now($workspace->timezone ?: 'Asia/Dhaka')->startOfMonth()->toDateString();

        return [
            'steps' => $steps,
            'completed' => count(array_filter($steps, fn (array $s): bool => $s['done'])),
            'total' => count($steps),
            'ai_replies' => [
                'used' => (int) DB::table('usage_counters')->where('workspace_id', $id)->where('metric', 'ai_replies')
                    ->where('day', '>=', $monthStart)->sum('value'),
                'limit' => self::PLAN_REPLY_LIMITS[$workspace->plan] ?? 500,
            ],
        ];
    }

    /**
     * @return array{total: int, ai: int, human: int, ai_pct: float}
     */
    private function conversationStats(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $row = DB::selectOne(
            "select count(*) filter (where has_in) as total,
                    count(*) filter (where has_in and has_ai and not has_agent) as ai,
                    count(*) filter (where has_in and has_agent) as human
             from (
                select m.conversation_id,
                       bool_or(m.direction = 'inbound') as has_in,
                       bool_or(m.sender_type = 'ai') as has_ai,
                       bool_or(m.sender_type = 'agent') as has_agent
                from messages m
                where m.workspace_id = ? and m.sent_at >= ? and m.sent_at < ?
                group by m.conversation_id
             ) t",
            [$this->ws->getKey(), $from->utc(), $to->utc()],
        );

        $total = (int) ($row->total ?? 0);
        $ai = (int) ($row->ai ?? 0);

        return ['total' => $total, 'ai' => $ai, 'human' => (int) ($row->human ?? 0), 'ai_pct' => $this->pct($ai, $total)];
    }

    /**
     * @return array{count: int, revenue: int}
     */
    private function orderStats(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $row = $this->chatOrders()
            ->where('created_at', '>=', $from->utc())
            ->where('created_at', '<', $to->utc())
            ->selectRaw('count(*) as n, coalesce(sum(total_minor), 0) as revenue')
            ->first();

        return ['count' => (int) ($row->n ?? 0), 'revenue' => (int) ($row->revenue ?? 0)];
    }

    private function chatOrders(): Builder
    {
        return DB::table('orders')
            ->where('workspace_id', $this->ws->getKey())
            ->whereNotIn('status', ['draft', 'cancelled'])
            ->where(fn ($q) => $q->whereNotNull('conversation_id')->orWhereIn('source', self::CHAT_SOURCES));
    }

    private function medianFirstResponse(CarbonImmutable $from, CarbonImmutable $to, ?string $channelId = null): ?int
    {
        $row = DB::selectOne(
            "select percentile_cont(0.5) within group (order by extract(epoch from (r.sent_at - f.sent_at))) as median
             from (
                select conversation_id, min(sent_at) as sent_at
                from messages
                where workspace_id = ? and direction = 'inbound' and sent_at >= ? and sent_at < ?".($channelId ? ' and channel_id = ?' : '').'
                group by conversation_id
             ) f
             join lateral (
                select m.sent_at from messages m
                where m.conversation_id = f.conversation_id and m.direction = \'outbound\' and m.sent_at >= f.sent_at
                order by m.sent_at limit 1
             ) r on true',
            array_values(array_filter([$this->ws->getKey(), $from->utc(), $to->utc(), $channelId])),
        );

        return isset($row->median) ? (int) round((float) $row->median) : null;
    }

    /**
     * Per-day AI-only vs human-handled conversations.
     *
     * @return list<array{date: string, ai: int, human: int}>
     */
    private function trend(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $rows = DB::select(
            "select day, count(*) filter (where has_in and not has_agent and has_ai) as ai,
                         count(*) filter (where has_in and has_agent) as human
             from (
                select to_char((m.sent_at at time zone ?)::date, 'YYYY-MM-DD') as day, m.conversation_id,
                       bool_or(m.direction = 'inbound') as has_in,
                       bool_or(m.sender_type = 'ai') as has_ai,
                       bool_or(m.sender_type = 'agent') as has_agent
                from messages m
                where m.workspace_id = ? and m.sent_at >= ? and m.sent_at < ?
                group by 1, 2
             ) t group by day",
            [$this->tz, $this->ws->getKey(), $from->utc(), $to->utc()],
        );

        $byDay = [];
        foreach ($rows as $r) {
            $byDay[$r->day] = ['ai' => (int) $r->ai, 'human' => (int) $r->human];
        }

        $out = [];
        for ($d = $from; $d < $to; $d = $d->addDay()) {
            $key = $d->toDateString();
            $out[] = ['date' => $key, 'ai' => $byDay[$key]['ai'] ?? 0, 'human' => $byDay[$key]['human'] ?? 0];
        }

        return $out;
    }

    /**
     * @param  list<array{date: string, ai: int, human: int}>  $trend
     * @param  array{total: int, ai: int, human: int, ai_pct: float}  $current
     * @param  array{total: int, ai: int, human: int, ai_pct: float}  $previous
     * @return array<string, mixed>
     */
    private function trendSummary(array $trend, array $current, array $previous, CarbonImmutable $from, CarbonImmutable $to): array
    {
        $busiest = null;
        foreach ($trend as $day) {
            $total = $day['ai'] + $day['human'];
            if ($total > 0 && ($busiest === null || $total > $busiest['total'])) {
                $busiest = ['date' => $day['date'], 'total' => $total];
            }
        }

        $days = max(1, (int) $from->diffInDays($to));
        $night = DB::selectOne(
            "select count(*) filter (where extract(hour from sent_at at time zone ?) between 21 and 22) as night, count(*) as total
             from messages where workspace_id = ? and direction = 'inbound' and sent_at >= ? and sent_at < ?",
            [$this->tz, $this->ws->getKey(), $from->utc(), $to->utc()],
        );

        return [
            'busiest_day' => $busiest,
            'ai_resolution_pct' => $current['ai_pct'],
            'ai_resolution_change_pts' => $previous['total'] > 0 ? round($current['ai_pct'] - $previous['ai_pct'], 1) : null,
            'avg_handoffs_per_day' => (int) round($current['human'] / $days),
            'night_share_pct' => $this->pct((int) ($night->night ?? 0), (int) ($night->total ?? 0)),
        ];
    }

    /**
     * Fallback AI usage for the dashboard card (the billing module may provide the `usage` shared prop instead).
     *
     * @return array<string, mixed>
     */
    private function usage(CarbonImmutable $today): array
    {
        $id = $this->ws->getKey();
        $monthStart = $today->startOfMonth();
        $weekFrom = $today->subDays(6);

        $daily = DB::table('usage_counters')
            ->where('workspace_id', $id)->where('metric', 'ai_replies')
            ->where('day', '>=', $weekFrom->toDateString())
            ->pluck('value', 'day')->all();

        $series = [];
        $todayValue = 0;
        for ($d = $weekFrom; $d <= $today; $d = $d->addDay()) {
            $key = $d->toDateString();
            $value = 0;
            foreach ($daily as $day => $v) {
                if (str_starts_with((string) $day, $key)) {
                    $value = (int) $v;
                }
            }
            $series[] = ['date' => $key, 'value' => $value];
            $todayValue = $value;
        }

        $used = (int) DB::table('usage_counters')
            ->where('workspace_id', $id)->where('metric', 'ai_replies')
            ->where('day', '>=', $monthStart->toDateString())->sum('value');

        $voice = DB::table('ai_usage_events')
            ->where('workspace_id', $id)->where('purpose', 'transcribe')->where('success', true)
            ->where('created_at', '>=', $monthStart->utc())->count();

        $limit = self::PLAN_REPLY_LIMITS[$this->ws->plan] ?? 500;
        $avg = (int) round(array_sum(array_column($series, 'value')) / max(1, count($series)));
        $remaining = max(0, $limit - $used);

        return [
            'plan' => $this->ws->plan,
            'limit' => $limit,
            'used' => $used,
            'today' => $todayValue,
            'daily_avg' => $avg,
            'voice_transcriptions' => $voice,
            'daily' => $series,
            'exhausts_on' => $avg > 0 && $remaining > 0 ? $today->addDays(intdiv($remaining, $avg))->toDateString() : null,
            'cost_usd_micros' => (int) DB::table('ai_usage_events')->where('workspace_id', $id)
                ->where('created_at', '>=', $monthStart->utc())->sum('cost_usd_micros'),
        ];
    }

    /**
     * @return array{rows: list<array<string, mixed>>, total: array<string, mixed>}
     */
    private function channelPerformance(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $id = $this->ws->getKey();
        $channels = DB::table('channels')->where('workspace_id', $id)->whereNull('disconnected_at')
            ->orderBy('connected_at')->get(['id', 'type', 'name']);

        $conv = collect(DB::select(
            "select channel_id, count(*) filter (where has_in) as total, count(*) filter (where has_in and has_ai and not has_agent) as ai
             from (select m.channel_id, m.conversation_id, bool_or(m.direction = 'inbound') as has_in,
                          bool_or(m.sender_type = 'ai') as has_ai, bool_or(m.sender_type = 'agent') as has_agent
                   from messages m where m.workspace_id = ? and m.sent_at >= ? and m.sent_at < ?
                   group by 1, 2) t group by channel_id",
            [$id, $from->utc(), $to->utc()],
        ))->keyBy('channel_id');

        $comments = collect(DB::select(
            'select channel_id, count(*) as total from comments where workspace_id = ? and created_at >= ? and created_at < ? group by channel_id',
            [$id, $from->utc(), $to->utc()],
        ))->keyBy('channel_id');

        $orders = collect(DB::select(
            "select c.channel_id, count(*) as n, coalesce(sum(o.total_minor), 0) as revenue
             from orders o join conversations c on c.id = o.conversation_id
             where o.workspace_id = ? and o.status not in ('draft', 'cancelled') and o.created_at >= ? and o.created_at < ?
             group by c.channel_id",
            [$id, $from->utc(), $to->utc()],
        ))->keyBy('channel_id');

        $rows = [];
        foreach ($channels as $ch) {
            $c = $conv->get($ch->id);
            $total = $ch->type === 'fb_comments' ? (int) ($comments->get($ch->id)->total ?? 0) : (int) ($c->total ?? 0);
            $rows[] = [
                'id' => $ch->id,
                'type' => $ch->type,
                'name' => $ch->name,
                'conversations' => $total,
                'ai_pct' => $c ? $this->pct((int) $c->ai, (int) $c->total) : null,
                'orders' => (int) ($orders->get($ch->id)->n ?? 0),
                'revenue_minor' => (int) ($orders->get($ch->id)->revenue ?? 0),
                'first_response_sec' => $ch->type === 'fb_comments' ? null : $this->medianFirstResponse($from, $to, $ch->id),
            ];
        }

        usort($rows, fn (array $a, array $b): int => $b['conversations'] <=> $a['conversations']);
        $max = max([1, ...array_column($rows, 'conversations')]);
        foreach ($rows as &$row) {
            $row['share'] = round($row['conversations'] / $max, 3);
        }
        unset($row);

        $totalConv = array_sum(array_column($rows, 'conversations'));
        $stats = $this->conversationStats($from, $to);

        return [
            'rows' => $rows,
            'total' => [
                'conversations' => $totalConv,
                'ai_pct' => $stats['ai_pct'],
                'orders' => array_sum(array_column($rows, 'orders')),
                'revenue_minor' => array_sum(array_column($rows, 'revenue_minor')),
                'first_response_sec' => $this->medianFirstResponse($from, $to),
            ],
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function channelHealth(): array
    {
        return array_values(DB::table('channels')->where('workspace_id', $this->ws->getKey())->whereNull('disconnected_at')
            ->orderBy('connected_at')
            ->get(['id', 'type', 'name', 'status', 'ai_enabled', 'last_error', 'last_error_at', 'last_event_at', 'token_expires_at'])
            ->map(fn ($ch): array => [
                'id' => $ch->id,
                'type' => $ch->type,
                'name' => $ch->name,
                'status' => $ch->status,
                'ai_enabled' => (bool) $ch->ai_enabled,
                'health' => match (true) {
                    in_array($ch->status, ['needs_reauth', 'error', 'disconnected'], true) => 'broken',
                    $ch->last_error_at !== null && CarbonImmutable::parse($ch->last_error_at)->gt(now()->subDay()) => 'attention',
                    $ch->token_expires_at !== null && CarbonImmutable::parse($ch->token_expires_at)->lt(now()->addDays(7)) => 'attention',
                    default => 'healthy',
                },
                'last_error' => $ch->last_error,
                'last_event_at' => $ch->last_event_at ? CarbonImmutable::parse($ch->last_event_at)->toIso8601String() : null,
            ])->all());
    }

    /**
     * Playbook performance (welcome, comment → DM).
     *
     * @return list<array<string, mixed>>
     */
    private function automations(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $id = $this->ws->getKey();
        $enabled = DB::table('playbooks')->where('workspace_id', $id)->pluck('enabled', 'key')->all();

        $runs = collect(DB::select(
            "select r.playbook_key, count(*) as runs, count(*) filter (where r.status in ('done', 'sent', 'completed', 'succeeded')) as sent,
                    count(distinct o.id) as orders, coalesce(sum(o.total_minor), 0) as revenue
             from playbook_runs r
             left join orders o on o.conversation_id = r.conversation_id and o.workspace_id = r.workspace_id
                  and o.status not in ('draft', 'cancelled') and o.created_at >= r.created_at
             where r.workspace_id = ? and r.created_at >= ? and r.created_at < ?
             group by r.playbook_key",
            [$id, $from->utc(), $to->utc()],
        ))->keyBy('playbook_key');

        $out = [];
        foreach (['comment_reply_dm', 'welcome'] as $key) {
            $r = $runs->get($key);
            $count = (int) ($r->runs ?? 0);
            $out[] = [
                'key' => $key,
                'enabled' => (bool) ($enabled[$key] ?? false),
                'runs' => $count,
                'messages' => (int) ($r->sent ?? 0),
                'orders' => (int) ($r->orders ?? 0),
                'revenue_minor' => (int) ($r->revenue ?? 0),
                'conversion_pct' => $this->pct((int) ($r->orders ?? 0), $count),
            ];
        }

        return $out;
    }

    /**
     * @return array{total: int, reasons: list<array{reason: string, count: int}>}
     */
    private function handoffReasons(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $rows = DB::table('conversations')->where('workspace_id', $this->ws->getKey())
            ->whereNotNull('handoff_at')->where('handoff_at', '>=', $from->utc())->where('handoff_at', '<', $to->utc())
            ->selectRaw("coalesce(nullif(handoff_reason, ''), 'other') as reason, count(*) as n")
            ->groupBy('reason')->orderByDesc('n')->limit(7)->get();

        $total = (int) DB::table('conversations')->where('workspace_id', $this->ws->getKey())
            ->whereNotNull('handoff_at')->where('handoff_at', '>=', $from->utc())->where('handoff_at', '<', $to->utc())->count();

        return [
            'total' => $total,
            'reasons' => array_values($rows->map(fn ($r): array => ['reason' => (string) $r->reason, 'count' => (int) $r->n])->all()),
        ];
    }

    /**
     * @return array{count: int, items: list<array<string, mixed>>}
     */
    private function waiting(): array
    {
        $base = DB::table('conversations as c')->where('c.workspace_id', $this->ws->getKey())
            ->where('c.status', '<>', 'closed')->where('c.ai_mode', 'human')->where('c.last_message_direction', 'inbound');

        $items = array_values((clone $base)->join('contacts as ct', 'ct.id', '=', 'c.contact_id')
            ->orderByRaw('coalesce(c.last_customer_message_at, c.last_message_at) asc nulls last')
            ->limit(4)
            ->get(['c.id', 'c.channel_type', 'c.handoff_reason', 'c.last_message_preview', 'c.last_customer_message_at', 'c.last_message_at', 'ct.display_name', 'ct.avatar_url'])
            ->map(fn ($c): array => [
                'id' => $c->id,
                'contact_name' => $c->display_name,
                'avatar_url' => $c->avatar_url,
                'channel_type' => $c->channel_type,
                'handoff_reason' => $c->handoff_reason,
                'preview' => $c->last_message_preview,
                'waiting_since' => ($at = $c->last_customer_message_at ?? $c->last_message_at) ? CarbonImmutable::parse($at)->toIso8601String() : null,
            ])->all());

        return ['count' => (clone $base)->count(), 'items' => $items];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function recentOrders(): array
    {
        $orders = DB::table('orders')->where('workspace_id', $this->ws->getKey())->where('status', '<>', 'draft')
            ->orderByDesc('created_at')->limit(4)
            ->get(['id', 'number', 'status', 'customer_name', 'total_minor', 'created_at']);

        $items = DB::table('order_items')->whereIn('order_id', $orders->pluck('id'))
            ->orderBy('created_at')->get(['order_id', 'product_name', 'quantity', 'image_url'])->groupBy('order_id');

        return array_values($orders->map(function ($o) use ($items): array {
            $lines = $items->get($o->id, collect());
            $first = $lines->first();

            return [
                'id' => $o->id,
                'number' => (int) $o->number,
                'status' => $o->status,
                'customer_name' => $o->customer_name,
                'total_minor' => (int) $o->total_minor,
                'title' => $first?->product_name,
                'quantity' => (int) ($first->quantity ?? 0),
                'extra_items' => max(0, $lines->count() - 1),
                'image_url' => $first?->image_url,
                'created_at' => CarbonImmutable::parse($o->created_at)->toIso8601String(),
            ];
        })->all());
    }

    /**
     * Up to three data-driven insight cards. Copy is translated client-side from `key` + `params`.
     *
     * @param  array{rows: list<array<string, mixed>>, total: array<string, mixed>}  $channels
     * @param  array{total: int, reasons: list<array{reason: string, count: int}>}  $handoffs
     * @param  array<string, mixed>  $summary
     * @return list<array{key: string, params: array<string, mixed>, href: string}>
     */
    private function insights(CarbonImmutable $from, CarbonImmutable $to, array $channels, array $handoffs, array $summary): array
    {
        $out = [];

        $comment = $this->chatOrders()->where('source', 'comment')
            ->where('created_at', '>=', $from->utc())->where('created_at', '<', $to->utc())
            ->selectRaw('count(*) as n, coalesce(sum(total_minor), 0) as revenue')->first();
        if ((int) ($comment->n ?? 0) > 0) {
            $out[] = ['key' => 'comment_orders', 'params' => ['count' => (int) $comment->n, 'amount_minor' => (int) $comment->revenue], 'href' => '/ai/playbooks'];
        }

        $top = $handoffs['reasons'][0] ?? null;
        if ($top !== null && $top['count'] > 0) {
            $out[] = ['key' => 'handoff_reason', 'params' => ['reason' => $top['reason'], 'count' => $top['count']], 'href' => '/ai/knowledge'];
        }

        if (($summary['night_share_pct'] ?? 0) >= 20) {
            $out[] = ['key' => 'night_traffic', 'params' => ['pct' => $summary['night_share_pct']], 'href' => '/ai/persona'];
        }

        $best = collect($channels['rows'])->sortByDesc('revenue_minor')->first();
        if (count($out) < 3 && $best !== null && $best['revenue_minor'] > 0) {
            $out[] = ['key' => 'top_channel', 'params' => ['channel' => $best['type'], 'amount_minor' => $best['revenue_minor']], 'href' => '/orders'];
        }

        return array_slice($out, 0, 3);
    }

    private function hasAnyConversation(): bool
    {
        return $this->hasActivity($this->ws);
    }

    /**
     * Whether the workspace has any conversation or order yet (switches the page between the
     * new-workspace layout and the full dashboard). Cheap, so it loads eagerly.
     */
    public function hasActivity(Workspace $workspace): bool
    {
        return DB::table('conversations')->where('workspace_id', $workspace->getKey())->exists()
            || DB::table('orders')->where('workspace_id', $workspace->getKey())->where('status', '<>', 'draft')->exists();
    }

    /**
     * @param  array<string, mixed>  $extra
     * @return array<string, mixed>
     */
    private function kpi(?int $value, ?int $previous, array $extra = []): array
    {
        return [
            'value' => $value,
            'previous' => $previous,
            'change_pct' => $value === null || ! $previous ? null : round((($value - $previous) / $previous) * 100, 1),
            ...$extra,
        ];
    }

    /**
     * Percentage KPI: the change is in percentage points.
     *
     * @param  array<string, mixed>  $extra
     * @return array<string, mixed>
     */
    private function kpiPoints(float $value, ?float $previous, array $extra = []): array
    {
        return [
            'value' => $value,
            'previous' => $previous,
            'change_pts' => $previous === null ? null : round($value - $previous, 1),
            ...$extra,
        ];
    }

    private function pct(int $part, int $total): float
    {
        return $total === 0 ? 0.0 : round(($part / $total) * 100, 1);
    }
}
