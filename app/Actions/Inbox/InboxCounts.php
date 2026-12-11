<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Models\Comment;
use App\Models\Conversation;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Badge counts for the inbox rail / mobile chips, and the sidebar `counters` (inbox = unread open threads,
 * comments = unreplied comments).
 */
final class InboxCounts
{
    /**
     * @return array<string, int|array<string, int>>
     */
    public function handle(User $actor): array
    {
        $row = Conversation::query()->selectRaw(<<<'SQL'
            count(*) filter (where status <> 'closed') as all_open,
            count(*) filter (where status <> 'closed' and assignee_user_id = ?) as mine,
            count(*) filter (where status <> 'closed' and assignee_user_id is null) as unassigned,
            count(*) filter (where status <> 'closed' and ai_mode = 'human' and last_message_direction = 'inbound') as needs_human,
            count(*) filter (where status <> 'closed' and ai_mode = 'ai') as ai,
            count(*) filter (where status = 'pending') as pending,
            count(*) filter (where status = 'closed') as resolved,
            count(*) filter (where status <> 'closed' and unread_count > 0) as unread
            SQL, [$actor->id])->toBase()->first();

        $channels = Conversation::query()->where('status', '!=', 'closed')
            ->groupBy('channel_type')->select('channel_type', DB::raw('count(*) as n'))->toBase()->pluck('n', 'channel_type');

        $comments = Comment::query()->where('is_own', false)->where('is_hidden', false)
            ->whereNull('public_reply_text')->whereNull('private_reply_text')->count();

        $views = [];
        foreach (['all_open' => 'all', 'mine' => 'mine', 'unassigned' => 'unassigned', 'needs_human' => 'needs_human', 'ai' => 'ai', 'pending' => 'pending', 'resolved' => 'resolved', 'unread' => 'unread'] as $col => $key) {
            $views[$key] = (int) ($row->{$col} ?? 0);
        }

        return [
            ...$views,
            'channels' => collect(['messenger', 'instagram', 'whatsapp'])->mapWithKeys(fn ($c) => [$c => (int) ($channels[$c] ?? 0)])->all(),
            'comments' => $comments,
        ];
    }

    /**
     * Sidebar counters (shared Inertia prop `counters`).
     *
     * @return array{inbox: int, comments: int}
     */
    public function counters(User $actor): array
    {
        $c = $this->handle($actor);

        return ['inbox' => (int) $c['unread'], 'comments' => (int) $c['comments']];
    }
}
