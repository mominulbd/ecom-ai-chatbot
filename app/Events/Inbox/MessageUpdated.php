<?php

declare(strict_types=1);

namespace App\Events\Inbox;

use App\Http\Resources\Inbox\MessageResource;
use App\Models\Message;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Broadcast as 'message.updated' on conversation.{id} + workspace.{id}. Payload: {MessageResource}.
 *
 * Broadcast immediately (ShouldBroadcastNow is a ShouldBroadcast) so the inbox stays live without a queue worker;
 * fire it through App\Actions\Inbox\Realtime::dispatch() to send after commit and never fail the request.
 */
class MessageUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Message $message) {}

    /**
     * @return list<PrivateChannel>
     */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('conversation.'.$this->message->conversation_id), new PrivateChannel('workspace.'.$this->message->workspace_id)];
    }

    public function broadcastAs(): string
    {
        return 'message.updated';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return MessageResource::make($this->message->loadMissing('sender'))->resolve();
    }
}
