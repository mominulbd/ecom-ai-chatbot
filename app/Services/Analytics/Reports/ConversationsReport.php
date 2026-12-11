<?php

declare(strict_types=1);

namespace App\Services\Analytics\Reports;

use App\Models\Workspace;
use App\Services\Analytics\ConversationFacts;
use App\Services\Analytics\DailyMetrics as M;
use App\Services\Analytics\Period;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Figma 12 · Conversations (36:37332): KPIs, weekly volume by channel, status breakdown with the 24-hour window tip,
 * top intents, first-response histogram and message types.
 *
 * @phpstan-import-type Series from M
 * @phpstan-import-type Fact from ConversationFacts
 */
final class ConversationsReport extends Report
{
    /** First-response histogram bucket upper bounds in seconds (null = open-ended). */
    public const array FRT_BUCKETS = ['lt10s' => 10, '10_30s' => 30, '30s_1m' => 60, '1_5m' => 300, '5_15m' => 900, 'gt15m' => null];

    public function build(Workspace $workspace, Period $period): array
    {
        $cur = $this->series($workspace, $period);
        $old = $this->series($workspace, $period->previous());
        $facts = $this->facts->for($workspace->id, $period);
        $prevFacts = $this->facts->for($workspace->id, $period->previous());

        return [
            'kpis' => $this->kpis($workspace, $period, $cur, $old, $facts, $prevFacts),
            'weekly' => $this->weekly($cur, $period),
            'status' => $this->status($facts),
            'intents' => $this->intents($workspace, $period, $facts),
            'first_response' => $this->histogram($facts),
            'message_types' => $this->messageTypes($workspace, $period),
            'links' => ['knowledge' => self::link('ai.knowledge')],
        ];
    }

    /**
     * @param  Series  $cur
     * @param  Series  $old
     * @param  list<Fact>  $facts
     * @param  list<Fact>  $prevFacts
     * @return array<string, array<string, mixed>>
     */
    private function kpis(Workspace $workspace, Period $period, array $cur, array $old, array $facts, array $prevFacts): array
    {
        $ch = $period->channels;
        $conv = M::sum($cur, 'conversations', $ch);
        $convPrev = M::sum($old, 'conversations', $ch);
        $ai = M::sum($cur, 'conv_ai_resolved', $ch);
        $team = M::sum($cur, 'conv_team_resolved', $ch);
        $prevResolved = M::sum($old, 'conv_ai_resolved', $ch) + M::sum($old, 'conv_team_resolved', $ch);

        [$chSql, $chBind] = self::channelSql($period, 'c.channel_type');
        $now = DB::selectOne(<<<SQL
            SELECT count(*) FILTER (WHERE c.status = 'open') AS open, count(*) FILTER (WHERE c.status = 'pending') AS snoozed
            FROM conversations c WHERE c.workspace_id = ?{$chSql}
            SQL, [$workspace->id, ...$chBind]);

        return [
            'new' => $this->kpi($conv, $convPrev, meta: ['daily_avg' => round($conv / max(1, $period->days()), 0)]),
            'resolved' => $this->kpi(self::pct($ai + $team, $conv), self::pct($prevResolved, $convPrev), 'percent', 'pts', meta: ['ai' => $ai, 'human' => $team]),
            'messages_per_chat' => $this->kpi(
                ($v = ConversationFacts::avg(array_column($facts, 'messages'))) === null ? null : round($v, 1),
                ($p = ConversationFacts::avg(array_column($prevFacts, 'messages'))) === null ? null : round($p, 1),
                'decimal', 'abs', true,
            ),
            'open_now' => $this->kpi((int) $now->open, null, meta: ['snoozed' => (int) $now->snoozed, 'neutral' => true]),
        ];
    }

    /**
     * Seven-day buckets from the period start, conversations (and comment threads) per channel.
     *
     * @param  Series  $cur
     * @return list<array{from: string, to: string, total: int, channels: array<string, int>}>
     */
    private function weekly(array $cur, Period $period): array
    {
        $weeks = array_chunk($cur, 7, true);
        $out = [];
        foreach ($weeks as $chunk) {
            $days = array_keys($chunk);
            $byChannel = [];
            $conv = M::byChannel($chunk, 'conversations', $period->channels);
            $comments = M::byChannel($chunk, 'comments', $period->channels);
            foreach (Period::CHANNELS as $channel) {
                if ($period->filtersChannel() && ! in_array($channel, $period->channels, true)) {
                    continue;
                }
                $byChannel[$channel] = ($conv[$channel] ?? 0) + (in_array($channel, ['fb_comments', 'tiktok'], true) ? ($comments[$channel] ?? 0) : 0);
            }
            $out[] = ['from' => $days[0], 'to' => $days[array_key_last($days)], 'total' => array_sum($byChannel), 'channels' => $byChannel];
        }

        return $out;
    }

    /**
     * @param  list<Fact>  $facts
     * @return array{rows: list<array{key: string, value: int, share: ?float}>, total: int, window_expired: int, window_whatsapp: int}
     */
    private function status(array $facts): array
    {
        $cutoff = CarbonImmutable::now()->subDay();
        $counts = ['ai_resolved' => 0, 'team_resolved' => 0, 'open' => 0, 'snoozed' => 0, 'waiting' => 0];
        $waWaiting = 0;

        foreach ($facts as $f) {
            $waiting = $f['status'] === 'open' && $f['last_direction'] === 'inbound' && $f['last_customer_at'] !== null && $f['last_customer_at']->lessThan($cutoff);
            $key = match (true) {
                $f['ai_resolved'] => 'ai_resolved',
                $f['team_resolved'] => 'team_resolved',
                $f['status'] === 'pending' => 'snoozed',
                $waiting => 'waiting',
                default => 'open',
            };
            $counts[$key]++;
            if ($waiting && $f['channel'] === 'whatsapp') {
                $waWaiting++;
            }
        }
        $total = count($facts);

        return [
            'rows' => array_map(fn ($k) => ['key' => $k, 'value' => $counts[$k], 'share' => self::pct($counts[$k], $total)], array_keys($counts)),
            'total' => $total,
            'window_expired' => $counts['waiting'],
            'window_whatsapp' => $waWaiting,
        ];
    }

    /**
     * Intents the AI tagged on its replies (`messages.ai_meta.intent`), per conversation in the cohort.
     *
     * @param  list<Fact>  $facts
     * @return list<array{intent: string, conversations: int, ai_resolution: ?float, response_seconds: ?float, share: ?float}>
     */
    private function intents(Workspace $workspace, Period $period, array $facts): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT DISTINCT m.conversation_id, m.ai_meta->>'intent' AS intent
            FROM messages m
            WHERE m.workspace_id = ? AND m.sender_type = 'ai' AND m.sent_at >= ? AND m.ai_meta->>'intent' IS NOT NULL
            SQL, [$workspace->id, $period->startUtc()]);

        $byId = [];
        foreach ($facts as $f) {
            $byId[$f['id']] = $f;
        }

        $groups = [];
        foreach ($rows as $r) {
            if (! isset($byId[$r->conversation_id])) {
                continue;
            }
            $groups[$r->intent][] = $byId[$r->conversation_id];
        }

        $out = [];
        foreach ($groups as $intent => $list) {
            $out[] = [
                'intent' => (string) $intent,
                'conversations' => count($list),
                'ai_resolution' => self::pct(count(array_filter($list, fn ($f) => $f['ai_resolved'])), count($list)),
                'response_seconds' => ConversationFacts::median(array_column($list, 'frt')),
            ];
        }
        usort($out, fn ($a, $b) => $b['conversations'] <=> $a['conversations']);
        $max = $out[0]['conversations'] ?? 0;

        return array_map(fn ($r) => $r + ['share' => self::pct($r['conversations'], $max)], array_slice($out, 0, 8));
    }

    /**
     * @param  list<Fact>  $facts
     * @return array{buckets: list<array{key: string, value: int}>, within_minute: ?float}
     */
    private function histogram(array $facts): array
    {
        $buckets = array_fill_keys(array_keys(self::FRT_BUCKETS), 0);
        $n = 0;
        $fast = 0;
        foreach ($facts as $f) {
            if ($f['frt'] === null) {
                continue;
            }
            $n++;
            $fast += $f['frt'] < 60 ? 1 : 0;
            foreach (self::FRT_BUCKETS as $key => $max) {
                if ($max === null || $f['frt'] < $max) {
                    $buckets[$key]++;
                    break;
                }
            }
        }

        return [
            'buckets' => array_map(fn ($k) => ['key' => $k, 'value' => $buckets[$k]], array_keys($buckets)),
            'within_minute' => self::pct($fast, $n),
        ];
    }

    /**
     * Inbound customer messages by type: text, image (screenshots), voice notes, stickers / other.
     *
     * @return list<array{type: string, count: int, share: ?float, extra: ?float}>
     */
    private function messageTypes(Workspace $workspace, Period $period): array
    {
        [$chSql, $chBind] = self::channelSql($period, 'c.channel_type');
        $rows = DB::select(<<<SQL
            SELECT CASE
                     WHEN m.content->>'type' = 'text' THEN 'text'
                     WHEN m.content->'attachments'->0->>'kind' IN ('image', 'photo') OR m.content->>'type' = 'image' THEN 'image'
                     WHEN m.content->'attachments'->0->>'kind' IN ('audio', 'voice') OR m.content->>'type' IN ('audio', 'voice') THEN 'voice'
                     ELSE 'other' END AS kind,
                   count(*) AS n,
                   count(*) FILTER (WHERE COALESCE(m.text, '') <> '') AS with_text,
                   count(*) FILTER (WHERE EXISTS (SELECT 1 FROM messages a WHERE a.conversation_id = m.conversation_id AND a.sender_type = 'ai'
                                                    AND a.sent_at >= m.sent_at AND a.sent_at < m.sent_at + interval '10 minutes')) AS ai_replied
            FROM messages m JOIN conversations c ON c.id = m.conversation_id
            WHERE m.workspace_id = ? AND m.direction = 'inbound' AND m.sent_at >= ? AND m.sent_at < ?{$chSql}
            GROUP BY 1
            SQL, [$workspace->id, $period->startUtc(), $period->endUtc(), ...$chBind]);

        $by = collect($rows)->keyBy('kind');
        $total = array_sum(array_map(fn ($r) => (int) $r->n, $rows));

        return array_map(function (string $type) use ($by, $total) {
            $r = $by->get($type);
            $n = (int) ($r->n ?? 0);

            return [
                'type' => $type,
                'count' => $n,
                'share' => self::pct($n, $total),
                // image: AI answered within 10 min ("AI ছবি চিনেছে"); voice: transcribed (has text).
                'extra' => match ($type) {
                    'image' => self::pct((int) ($r->ai_replied ?? 0), $n),
                    'voice' => self::pct((int) ($r->with_text ?? 0), $n),
                    default => null,
                },
            ];
        }, ['text', 'image', 'voice', 'other']);
    }
}
