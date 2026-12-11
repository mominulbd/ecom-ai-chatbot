<?php

declare(strict_types=1);

namespace App\Events\Inbox;

use App\Http\Resources\Inbox\ConversationResource;
use App\Models\Conversation;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Broadcast as 'conversation.created' on workspace.{id}. Payload: {ConversationResource}.
 *
 * Broadcast immediately (ShouldBroadcastNow is a ShouldBroadcast) so the inbox stays live without a queue worker;
 * fire it through App\Actions\Inbox\Realtime::dispatch() to send after commit and never fail the request.
 */
class ConversationCreated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Conversation $conversation) {}

    /**
     * @return list<PrivateChannel>
     */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('workspace.'.$this->conversation->workspace_id)];
    }

    public function broadcastAs(): string
    {
        return 'conversation.created';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return ConversationResource::make($this->conversation->loadMissing(ConversationResource::RELATIONS))->resolve();
    }
}
