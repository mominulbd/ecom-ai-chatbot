<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Events\Inbox\ConversationUpdated;
use App\Http\Resources\Inbox\ConversationResource;
use App\Models\Conversation;

/**
 * Refreshes a conversation with its resource relations and broadcasts `conversation.updated`.
 */
final class BroadcastConversation
{
    public static function updated(Conversation $c): Conversation
    {
        $c = $c->fresh(ConversationResource::RELATIONS) ?? $c;
        $c->loadCount('orders');
        Realtime::dispatch(new ConversationUpdated($c));

        return $c;
    }
}
