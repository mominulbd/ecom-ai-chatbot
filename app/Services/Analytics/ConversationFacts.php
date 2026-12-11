<?php

declare(strict_types=1);

namespace App\Services\Analytics;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * One row of facts per conversation created in a period (the cohort used by the non-additive metrics: response-time
 * medians, status breakdown, agent leaderboard). Times are UTC CarbonImmutable; durations in seconds.
 *
 * @phpstan-type Fact array{id: string, channel: string, status: string, created_at: CarbonImmutable, closed_at: ?CarbonImmutable, handoff_at: ?CarbonImmutable, handoff_reason: ?string, assignee: ?string, last_direction: ?string, last_customer_at: ?CarbonImmutable, has_agent: bool, has_order: bool, messages: int, first_in: ?CarbonImmutable, first_out: ?CarbonImmutable, first_out_by: ?string, first_ai: ?CarbonImmutable, first_agent: ?CarbonImmutable, first_agent_user: ?string, frt: ?int, frt_ai: ?int, frt_human: ?int, human: bool, ai_resolved: bool, team_resolved: bool}
 */
final class ConversationFacts
{
    /** @var array<string, list<Fact>> */
    private array $cache = [];

    /**
     * @return list<Fact>
     */
    public function for(string $workspaceId, Period $period): array
    {
        $key = $workspaceId.'|'.$period->from->toDateString().'|'.$period->to->toDateString().'|'.implode(',', $period->channels);

        return $this->cache[$key] ??= $this->load($workspaceId, $period);
    }

    /**
     * @return list<Fact>
     */
    private function load(string $workspaceId, Period $period): array
    {
        $bindings = [$workspaceId, $period->startUtc(), $period->endUtc()];
        $channelSql = '';
        if ($period->filtersChannel()) {
            $channelSql = ' AND c.channel_type IN ('.implode(',', array_fill(0, count($period->channels), '?')).')';
            array_push($bindings, ...$period->channels);
        }

        $rows = DB::select(<<<SQL
            SELECT c.id, c.channel_type, c.status, c.created_at, c.closed_at, c.handoff_at, c.handoff_reason,
                   c.assignee_user_id, c.last_message_direction, c.last_customer_message_at,
                   s.first_in, s.messages, s.has_agent,
                   EXISTS (SELECT 1 FROM orders o WHERE o.conversation_id = c.id AND o.status <> 'draft') AS has_order,
                   (SELECT min(m.sent_at) FROM messages m WHERE m.conversation_id = c.id AND m.sender_type = 'ai' AND m.sent_at >= s.first_in) AS first_ai,
                   fa.sent_at AS first_agent, fa.sender_user_id AS first_agent_user
            FROM conversations c
            CROSS JOIN LATERAL (
                SELECT min(m.sent_at) FILTER (WHERE m.direction = 'inbound') AS first_in,
                       count(*) AS messages,
                       bool_or(m.sender_type = 'agent') AS has_agent
                FROM messages m WHERE m.conversation_id = c.id
            ) s
            LEFT JOIN LATERAL (
                SELECT m.sent_at, m.sender_user_id FROM messages m
                WHERE m.conversation_id = c.id AND m.sender_type = 'agent' AND m.sent_at >= COALESCE(c.handoff_at, s.first_in, c.created_at)
                ORDER BY m.sent_at LIMIT 1
            ) fa ON true
            WHERE c.workspace_id = ? AND c.created_at >= ? AND c.created_at < ?{$channelSql}
            SQL, $bindings);

        $t = static fn ($v): ?CarbonImmutable => $v === null ? null : CarbonImmutable::parse($v)->utc();
        $out = [];

        foreach ($rows as $r) {
            $firstIn = $t($r->first_in);
            $firstAi = $t($r->first_ai);
            $firstAgent = $t($r->first_agent);
            $handoff = $t($r->handoff_at);
            $hasAgent = (bool) $r->has_agent;
            $human = $handoff !== null || $hasAgent;

            $firstOut = null;
            $firstOutBy = null;
            foreach (['ai' => $firstAi, 'agent' => $firstAgent] as $by => $at) {
                if ($at !== null && ($firstOut === null || $at->lessThan($firstOut))) {
                    $firstOut = $at;
                    $firstOutBy = $by;
                }
            }

            $out[] = [
                'id' => (string) $r->id,
                'channel' => (string) $r->channel_type,
                'status' => (string) $r->status,
                'created_at' => CarbonImmutable::parse($r->created_at)->utc(),
                'closed_at' => $t($r->closed_at),
                'handoff_at' => $handoff,
                'handoff_reason' => $r->handoff_reason,
                'assignee' => $r->assignee_user_id,
                'last_direction' => $r->last_message_direction,
                'last_customer_at' => $t($r->last_customer_message_at),
                'has_agent' => $hasAgent,
                'has_order' => (bool) $r->has_order,
                'messages' => (int) $r->messages,
                'first_in' => $firstIn,
                'first_out' => $firstOut,
                'first_out_by' => $firstOutBy,
                'first_ai' => $firstAi,
                'first_agent' => $firstAgent,
                'first_agent_user' => $r->first_agent_user,
                'frt' => $firstIn && $firstOut ? (int) $firstIn->diffInSeconds($firstOut) : null,
                'frt_ai' => $firstIn && $firstAi ? (int) $firstIn->diffInSeconds($firstAi) : null,
                // Human first response: from the hand-off (or the first customer message) to the first agent reply.
                'frt_human' => $firstAgent && ($handoff ?? $firstIn) ? (int) ($handoff ?? $firstIn)->diffInSeconds($firstAgent) : null,
                'human' => $human,
                'ai_resolved' => $r->status === 'closed' && ! $human,
                'team_resolved' => $r->status === 'closed' && $human,
            ];
        }

        return $out;
    }

    /**
     * @param  list<int|float|null>  $values
     */
    public static function median(array $values): ?float
    {
        $values = array_values(array_filter($values, static fn ($v) => $v !== null));
        if ($values === []) {
            return null;
        }
        sort($values);
        $n = count($values);
        $mid = intdiv($n, 2);

        return $n % 2 ? (float) $values[$mid] : ($values[$mid - 1] + $values[$mid]) / 2;
    }

    /**
     * @param  list<int|float|null>  $values
     */
    public static function avg(array $values): ?float
    {
        $values = array_values(array_filter($values, static fn ($v) => $v !== null));

        return $values === [] ? null : array_sum($values) / count($values);
    }
}
