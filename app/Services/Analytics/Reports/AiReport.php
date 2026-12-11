<?php

declare(strict_types=1);

namespace App\Services\Analytics\Reports;

use App\Models\Workspace;
use App\Services\Analytics\DailyMetrics as M;
use App\Services\Analytics\Period;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Figma 12 · AI performance (36:65500): resolution vs hand-off with the 80 % goal, hand-off reasons, questions the AI
 * could not answer, and like / dislike feedback.
 *
 * @phpstan-import-type Series from M
 */
final class AiReport extends Report
{
    public const int GOAL = 80;

    /** conversations.handoff_reason codes → the reason groups drawn in Figma. */
    public const array REASON_GROUPS = [
        'explicit_human_request' => 'human_request',
        'human_request' => 'human_request',
        'low_confidence' => 'low_confidence',
        'no_retrieval_hits' => 'low_confidence',
        'verifier_failed' => 'low_confidence',
        'invalid_output' => 'low_confidence',
        'model_requested' => 'low_confidence',
        'repeated_question' => 'low_confidence',
        'refund_or_complaint' => 'complaint',
        'complaint' => 'complaint',
        'return' => 'complaint',
        'price_negotiation' => 'price',
        'negotiation' => 'price',
        'payment' => 'payment',
        'payment_issue' => 'payment',
    ];

    /** Hand-off reasons that mean "the AI did not know the answer". */
    public const array UNANSWERED_REASONS = ['no_retrieval_hits', 'low_confidence', 'knowledge_gap', 'unanswered'];

    public function build(Workspace $workspace, Period $period): array
    {
        $cur = $this->series($workspace, $period);
        $old = $this->series($workspace, $period->previous());
        $ch = $period->channels;
        $conv = M::sum($cur, 'conversations', $ch);
        $convPrev = M::sum($old, 'conversations', $ch);
        $handoffs = M::sum($cur, 'conv_handoffs', $ch);
        $feedback = $this->aiFeedback($workspace, $period);
        $feedbackPrev = $this->aiFeedback($workspace, $period->previous());
        $unanswered = $this->unanswered($workspace, $period, 50);
        $unansweredPrev = $this->unanswered($workspace, $period->previous(), 500);
        $rated = $feedback['likes'] + $feedback['dislikes'];

        return [
            'kpis' => [
                'ai_resolution' => $this->kpi(self::pct(M::sum($cur, 'conv_ai_resolved', $ch), $conv), self::pct(M::sum($old, 'conv_ai_resolved', $ch), $convPrev), 'percent', 'pts'),
                'handoff_rate' => $this->kpi(self::pct($handoffs, $conv), self::pct(M::sum($old, 'conv_handoffs', $ch), $convPrev), 'percent', 'pts', true, ['handoffs' => $handoffs]),
                'dislike_rate' => $this->kpi(self::pct($feedback['dislikes'], $rated), self::pct($feedbackPrev['dislikes'], $feedbackPrev['likes'] + $feedbackPrev['dislikes']), 'percent', 'pts', true, ['dislikes' => $feedback['dislikes'], 'ratings' => $rated]),
                'unanswered' => $this->kpi($unanswered['total'], $unansweredPrev['total'], 'count', 'abs', true),
            ],
            'daily' => $this->daily($cur, $ch),
            'goal' => self::GOAL,
            'reasons' => $this->reasons($workspace, $period),
            'unanswered' => $unanswered,
            'feedback' => $feedback + ['recent' => $this->recentDislikes($workspace, $period)],
            'links' => [
                'knowledge' => self::link('ai.knowledge'),
                'inbox' => self::link('inbox.index'),
            ],
        ];
    }

    /**
     * @param  Series  $cur
     * @param  list<string>  $ch
     * @return list<array{date: string, resolution: ?float, handoff: ?float}>
     */
    private function daily(array $cur, array $ch): array
    {
        $out = [];
        foreach ($cur as $day => $byChannel) {
            $one = [$day => $byChannel];
            $conv = M::sum($one, 'conversations', $ch);
            $out[] = [
                'date' => $day,
                'resolution' => self::pct(M::sum($one, 'conv_ai_resolved', $ch), $conv),
                'handoff' => self::pct(M::sum($one, 'conv_handoffs', $ch), $conv),
            ];
        }

        return $out;
    }

    /**
     * @return array{total: int, rows: list<array{reason: string, count: int, share: ?float}>}
     */
    public function reasons(Workspace $workspace, Period $period): array
    {
        [$chSql, $chBind] = self::channelSql($period, 'c.channel_type');
        $rows = DB::select(<<<SQL
            SELECT c.handoff_reason AS reason, count(*) AS n FROM conversations c
            WHERE c.workspace_id = ? AND c.created_at >= ? AND c.created_at < ? AND c.handoff_at IS NOT NULL{$chSql}
            GROUP BY 1
            SQL, [$workspace->id, $period->startUtc(), $period->endUtc(), ...$chBind]);

        $groups = array_fill_keys(['human_request', 'low_confidence', 'complaint', 'price', 'payment', 'other'], 0);
        foreach ($rows as $r) {
            $groups[self::REASON_GROUPS[(string) $r->reason] ?? 'other'] += (int) $r->n;
        }
        $total = array_sum($groups);
        $out = [];
        foreach ($groups as $reason => $n) {
            if ($reason !== 'other') {
                $out[] = ['reason' => $reason, 'count' => $n, 'share' => self::pct($n, $total)];
            }
        }
        usort($out, fn ($a, $b) => $b['count'] <=> $a['count']);
        $out[] = ['reason' => 'other', 'count' => $groups['other'], 'share' => self::pct($groups['other'], $total)];

        return ['total' => $total, 'rows' => $out];
    }

    /**
     * Questions the AI could not answer: the customer message that triggered an "unknown answer" hand-off, plus AI
     * replies flagged `ai_meta.unanswered = true` (their `reply_to_message_id`). Grouped by normalised text.
     *
     * @return array{total: int, distinct: int, rows: list<array{question: string, count: int, last_at: string, channel: string}>}
     */
    public function unanswered(Workspace $workspace, Period $period, int $limit = 10): array
    {
        [$chSql, $chBind] = self::channelSql($period, 'c.channel_type');
        $reasons = implode(',', array_map(fn ($r) => "'".$r."'", self::UNANSWERED_REASONS));

        $rows = DB::select(<<<SQL
            WITH q AS (
                SELECT q.text, q.sent_at, c.channel_type
                FROM conversations c
                CROSS JOIN LATERAL (
                    SELECT m.text, m.sent_at FROM messages m
                    WHERE m.conversation_id = c.id AND m.direction = 'inbound' AND m.sent_at <= c.handoff_at AND COALESCE(m.text, '') <> ''
                    ORDER BY m.sent_at DESC LIMIT 1
                ) q
                WHERE c.workspace_id = ? AND c.handoff_at >= ? AND c.handoff_at < ? AND c.handoff_reason IN ({$reasons}){$chSql}
                UNION ALL
                SELECT q.text, q.sent_at, c.channel_type
                FROM messages a
                JOIN messages q ON q.id = a.reply_to_message_id
                JOIN conversations c ON c.id = a.conversation_id
                WHERE a.workspace_id = ? AND a.sender_type = 'ai' AND a.sent_at >= ? AND a.sent_at < ?
                  AND a.ai_meta->>'unanswered' = 'true' AND COALESCE(q.text, '') <> ''{$chSql}
            )
            SELECT lower(btrim(text)) AS k, min(text) AS question, count(*) AS n, max(sent_at) AS last_at,
                   (array_agg(channel_type ORDER BY sent_at DESC))[1] AS channel
            FROM q GROUP BY 1 ORDER BY n DESC, last_at DESC
            SQL, [$workspace->id, $period->startUtc(), $period->endUtc(), ...$chBind, $workspace->id, $period->startUtc(), $period->endUtc(), ...$chBind]);

        return [
            'total' => array_sum(array_map(fn ($r) => (int) $r->n, $rows)),
            'distinct' => count($rows),
            'rows' => array_map(fn ($r) => [
                'question' => (string) $r->question,
                'count' => (int) $r->n,
                'last_at' => CarbonImmutable::parse($r->last_at)->toIso8601String(),
                'channel' => (string) $r->channel,
            ], array_values(array_slice($rows, 0, $limit))),
        ];
    }

    /**
     * @return list<array{conversation_id: string, contact: string, note: string, at: string}>
     */
    private function recentDislikes(Workspace $workspace, Period $period): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT m.conversation_id, ct.display_name, COALESCE(m.ai_meta->>'feedback_note', m.text, '') AS note, m.sent_at
            FROM messages m JOIN conversations c ON c.id = m.conversation_id JOIN contacts ct ON ct.id = c.contact_id
            WHERE m.workspace_id = ? AND m.sender_type = 'ai' AND m.sent_at >= ? AND m.sent_at < ? AND m.ai_meta->>'feedback' = 'dislike'
            ORDER BY m.sent_at DESC LIMIT 2
            SQL, [$workspace->id, $period->startUtc(), $period->endUtc()]);

        return array_values(array_map(fn ($r) => [
            'conversation_id' => (string) $r->conversation_id,
            'contact' => (string) $r->display_name,
            'note' => (string) $r->note,
            'at' => CarbonImmutable::parse($r->sent_at)->toIso8601String(),
        ], $rows));
    }
}
