<?php

declare(strict_types=1);

namespace App\Events\Channels;

use App\Http\Resources\Channels\ChannelResource;
use App\Models\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Broadcast as 'channel.updated' on workspace.{id} when a channel's status or health changes
 * (connect, disconnect, needs_reauth, health check). Payload: {ChannelResource}.
 */
class ChannelStatusChanged implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Channel $channel, public ?string $previousStatus = null) {}

    /**
     * @return list<PrivateChannel>
     */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('workspace.'.$this->channel->workspace_id)];
    }

    public function broadcastAs(): string
    {
        return 'channel.updated';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [...ChannelResource::make($this->channel)->resolve(), 'previous_status' => $this->previousStatus];
    }
}
