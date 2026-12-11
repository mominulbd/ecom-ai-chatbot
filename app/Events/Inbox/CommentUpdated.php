<?php

declare(strict_types=1);

namespace App\Events\Inbox;

use App\Http\Resources\Inbox\CommentResource;
use App\Models\Comment;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Broadcast as 'comment.updated' on workspace.{id}. Payload: {CommentResource}.
 *
 * Broadcast immediately (ShouldBroadcastNow is a ShouldBroadcast) so the inbox stays live without a queue worker;
 * fire it through App\Actions\Inbox\Realtime::dispatch() to send after commit and never fail the request.
 */
class CommentUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Comment $comment) {}

    /**
     * @return list<PrivateChannel>
     */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('workspace.'.$this->comment->workspace_id)];
    }

    public function broadcastAs(): string
    {
        return 'comment.updated';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return CommentResource::make($this->comment->loadMissing('channel'))->resolve();
    }
}
