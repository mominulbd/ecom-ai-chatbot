<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Models\Conversation;

/**
 * Clears the unread counter (sidebar badge).
 */
final class MarkConversationRead
{
    public function handle(Conversation $c): Conversation
    {
        if ($c->unread_count > 0) {
            Conversation::query()->whereKey($c->id)->update(['unread_count' => 0]);

            return BroadcastConversation::updated($c);
        }

        return $c;
    }
}
