<?php

declare(strict_types=1);

namespace App\Services\Analytics\Reports;

use App\Models\Workspace;
use App\Services\Analytics\ConversationFacts as F;
use App\Services\Analytics\Period;
use Illuminate\Support\Facades\DB;

/**
 * Figma 12 · Team (37:14652): team KPIs, agent leaderboard with an AI comparison row, hourly hand-offs vs agents
 * online, and coaching tips. `agent_id` narrows the KPIs to one agent.
 *
 * @phpstan-import-type Fact from F
 */
final class TeamReport extends Report
{
    /** "Answered within 5 minutes" SLA, seconds. */
    public const int SLA = 300;

    public function build(Workspace $workspace, Period $period): array
    {
        $facts = $this->facts->for($workspace->id, $period);
        $prevFacts = $this->facts->for($workspace->id, $period->previous());
        $members = $this->members($workspace);
        $agents = $this->leaderboard($workspace, $period, $facts, $members);

        $mine = fn (array $list) => $period->agentId === null ? $list : array_values(array_filter($list, fn ($f) => ($f['assignee'] ?? $f['first_agent_user']) === $period->agentId || $f['first_agent_user'] === $period->agentId));
        $cur = array_values(array_filter($mine($facts), fn ($f) => $f['human']));
        $old = array_values(array_filter($mine($prevFacts), fn ($f) => $f['human']));
        $csat = $this->csat($workspace, $period, true, $period->agentId);
        $csatPrev = $this->csat($workspace, $period->previous(), true, $period->agentId);

        return [
            'kpis' => [
                'team_handled' => $this->kpi(count($cur), count($old), meta: ['neutral' => true]),
                'first_response' => $this->kpi(F::median(array_column($cur, 'frt_human')), F::median(array_column($old, 'frt_human')), 'seconds', 'abs', true, ['target' => self::SLA]),
                'resolution_time' => $this->kpi(F::avg(array_map($this->resolution(...), $cur)), F::avg(array_map($this->resolution(...), $old)), 'seconds', 'abs', true),
                'csat' => $this->kpi($csat['avg'], $csatPrev['avg'], 'rating', 'abs', meta: ['ratings' => $csat['count']]),
            ],
            'members' => array_values(array_map(fn ($m) => ['id' => $m['id'], 'name' => $m['name']], $members)),
            'agents' => $agents,
            'ai' => $this->aiRow($workspace, $period, $facts),
            'hourly' => $this->hourly($workspace, $period),
            'tips' => $this->tips($agents),
        ];
    }

    /**
     * Seconds from hand-off (or first customer message) to close, for closed human-handled chats.
     *
     * @param  Fact  $f
     */
    private function resolution(array $f): ?int
    {
        $start = $f['handoff_at'] ?? $f['first_in'];

        return $f['closed_at'] !== null && $start !== null ? (int) $start->diffInSeconds($f['closed_at']) : null;
    }

    /**
     * @return array<string, array{id: string, name: string, role: string, availability: ?string}>
     */
    private function members(Workspace $workspace): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT u.id, u.name, wu.role, wu.availability FROM workspace_user wu JOIN users u ON u.id = wu.user_id
            WHERE wu.workspace_id = ? ORDER BY u.name
            SQL, [$workspace->id]);

        $out = [];
        foreach ($rows as $r) {
            $out[(string) $r->id] = ['id' => (string) $r->id, 'name' => (string) $r->name, 'role' => (string) $r->role, 'availability' => $r->availability];
        }

        return $out;
    }

    /**
     * @param  array<string, array<string, mixed>>  $members
     * @param  list<Fact>  $facts
     * @return list<array<string, mixed>>
     */
    public function leaderboard(Workspace $workspace, Period $period, array $facts, array $members): array
    {
        $orders = collect(DB::select(<<<'SQL'
            SELECT o.created_by_user_id AS uid, count(*) AS n,
                   COALESCE(sum(o.total_minor) FILTER (WHERE o.status NOT IN ('cancelled', 'returned')), 0) AS revenue
            FROM orders o WHERE o.workspace_id = ? AND o.status <> 'draft' AND o.created_at >= ? AND o.created_at < ?
              AND o.created_by_type = 'user' AND o.created_by_user_id IS NOT NULL
            GROUP BY 1
            SQL, [$workspace->id, $period->startUtc(), $period->endUtc()]))->keyBy('uid');

        $out = [];
        foreach ($members as $id => $m) {
            $chats = array_values(array_filter($facts, fn ($f) => ($f['assignee'] ?? $f['first_agent_user']) === $id));
            $answered = array_values(array_filter($facts, fn ($f) => $f['first_agent_user'] === $id));
            $o = $orders->get($id);
            if ($chats === [] && $answered === [] && $o === null) {
                continue;
            }
            $frts = array_column($answered, 'frt_human');
            $within = array_filter($frts, fn ($s) => $s !== null && $s <= self::SLA);
            $csat = $this->csat($workspace, $period, null, $id);

            $out[] = [
                'user_id' => $id,
                'name' => $m['name'],
                'role' => $m['role'],
                'availability' => $m['availability'],
                'chats' => count($chats),
                'first_response' => F::median($frts),
                'resolution' => F::avg(array_map($this->resolution(...), $chats)),
                'within_sla' => self::pct(count($within), count(array_filter($frts, fn ($s) => $s !== null))),
                'csat' => $csat['avg'],
                'orders' => (int) ($o->n ?? 0),
                'revenue_minor' => (int) ($o->revenue ?? 0),
            ];
        }
        usort($out, fn ($a, $b) => $b['chats'] <=> $a['chats']);

        return $out;
    }

    /**
     * @param  list<Fact>  $facts
     * @return array<string, mixed>
     */
    private function aiRow(Workspace $workspace, Period $period, array $facts): array
    {
        $ai = array_values(array_filter($facts, fn ($f) => $f['first_ai'] !== null));
        $frts = array_column($ai, 'frt_ai');
        $resolved = array_filter($ai, fn ($f) => $f['ai_resolved'] && $f['closed_at'] !== null);
        $o = DB::selectOne(<<<'SQL'
            SELECT count(*) AS n, COALESCE(sum(o.total_minor) FILTER (WHERE o.status NOT IN ('cancelled', 'returned')), 0) AS revenue
            FROM orders o WHERE o.workspace_id = ? AND o.status <> 'draft' AND o.created_at >= ? AND o.created_at < ? AND o.created_by_type = 'ai'
            SQL, [$workspace->id, $period->startUtc(), $period->endUtc()]);

        return [
            'chats' => count($ai),
            'first_response' => F::median($frts),
            'resolution' => F::avg(array_values(array_map(fn ($f) => (int) $f['created_at']->diffInSeconds($f['closed_at']), $resolved))),
            'within_sla' => self::pct(count(array_filter($frts, fn ($s) => $s !== null && $s <= self::SLA)), count(array_filter($frts, fn ($s) => $s !== null))),
            'csat' => $this->csat($workspace, $period, false)['avg'],
            'orders' => (int) $o->n,
            'revenue_minor' => (int) $o->revenue,
        ];
    }

    /**
     * Hand-offs per local hour of day vs the average number of agents who replied in that hour.
     *
     * @return list<array{hour: int, handoffs: int, agents: float, understaffed: bool}>
     */
    public function hourly(Workspace $workspace, Period $period): array
    {
        $tz = $period->timezone;
        [$chSql, $chBind] = self::channelSql($period, 'c.channel_type');
        $handoffs = collect(DB::select(<<<SQL
            SELECT extract(hour FROM (c.handoff_at AT TIME ZONE ?))::int AS h, count(*) AS n
            FROM conversations c WHERE c.workspace_id = ? AND c.handoff_at >= ? AND c.handoff_at < ?{$chSql}
            GROUP BY 1
            SQL, [$tz, $workspace->id, $period->startUtc(), $period->endUtc(), ...$chBind]))->pluck('n', 'h');

        $agents = collect(DB::select(<<<'SQL'
            SELECT h, sum(n)::float AS n FROM (
                SELECT (m.sent_at AT TIME ZONE ?)::date AS d, extract(hour FROM (m.sent_at AT TIME ZONE ?))::int AS h, count(DISTINCT m.sender_user_id) AS n
                FROM messages m WHERE m.workspace_id = ? AND m.sender_type = 'agent' AND m.sent_at >= ? AND m.sent_at < ? AND m.sender_user_id IS NOT NULL
                GROUP BY 1, 2
            ) x GROUP BY h
            SQL, [$tz, $tz, $workspace->id, $period->startUtc(), $period->endUtc()]))->pluck('n', 'h');

        $days = max(1, $period->days());
        $values = array_map(fn ($h) => (int) ($handoffs[$h] ?? 0), range(0, 23));
        $sorted = $values;
        sort($sorted);
        $p75 = $sorted[17] ?? 0;

        return array_map(function (int $h) use ($values, $agents, $days, $p75) {
            $online = round(((float) ($agents[$h] ?? 0)) / $days, 1);

            return [
                'hour' => $h,
                'handoffs' => $values[$h],
                'agents' => $online,
                'understaffed' => $values[$h] > 0 && $values[$h] >= $p75 && $online <= 1.0,
            ];
        }, range(0, 23));
    }

    /**
     * @param  list<array<string, mixed>>  $agents
     * @return list<array{key: string, params: array<string, mixed>}>
     */
    private function tips(array $agents): array
    {
        $tips = [];
        $slow = collect($agents)->filter(fn ($a) => $a['within_sla'] !== null && $a['within_sla'] < 70)->sortBy('within_sla')->first();
        if ($slow) {
            $tips[] = ['key' => 'slow_agent', 'params' => ['name' => $slow['name'], 'rate' => $slow['within_sla']]];
        }
        $best = collect($agents)->filter(fn ($a) => $a['chats'] >= 5)->sortByDesc(fn ($a) => $a['orders'] / max(1, $a['chats']))->first();
        if ($best && $best['orders'] > 0) {
            $tips[] = ['key' => 'top_converter', 'params' => ['name' => $best['name'], 'rate' => round($best['orders'] / max(1, $best['chats']) * 100, 1)]];
        }
        $tips[] = ['key' => 'saved_replies', 'params' => []];

        return array_slice($tips, 0, 3);
    }
}
