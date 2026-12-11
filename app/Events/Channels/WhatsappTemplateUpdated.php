<?php

declare(strict_types=1);

namespace App\Events\Channels;

use App\Http\Resources\Channels\WhatsappTemplateResource;
use App\Models\WhatsappTemplate;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Broadcast as 'whatsapp_template.updated' on workspace.{id} (review status / quality webhooks, sync).
 */
class WhatsappTemplateUpdated implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public WhatsappTemplate $template) {}

    /**
     * @return list<PrivateChannel>
     */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('workspace.'.$this->template->workspace_id)];
    }

    public function broadcastAs(): string
    {
        return 'whatsapp_template.updated';
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return WhatsappTemplateResource::make($this->template)->resolve();
    }
}
