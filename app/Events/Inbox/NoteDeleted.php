<?php

declare(strict_types=1);

namespace App\Events\Inbox;

use App\Http\Resources\Inbox\NoteResource;
use App\Models\Note;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Broadcast as 'note.deleted' on conversation.{id}. Payload: {NoteResource}.
 *
 * Broadcast immediately (ShouldBroadcastNow is a ShouldBroadcast) so the inbox stays live without a queue worker;
 * fire it through App\Actions\Inbox\Realtime::dispatch() to send after commit and never fail the request.
 */
class NoteDeleted implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Note $note) {}

    /**
     * @return list<PrivateChannel>
     */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('conversation.'.$this->note->conversation_id)];
    }

    public function broadcastAs(): string
    {
        return 'note.deleted';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return ['id' => $this->note->id, 'conversation_id' => $this->note->conversation_id];
    }
}
