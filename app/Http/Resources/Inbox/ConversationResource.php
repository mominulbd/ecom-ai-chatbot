<?php

declare(strict_types=1);

namespace App\Http\Resources\Inbox;

use App\Actions\Inbox\MessagingWindow;
use App\Enums\ConversationStatus;
use App\Enums\MessageDirection;
use App\Models\Conversation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Inbox conversation (list row + thread header). `window` is the 24 h messaging window.
 *
 * @mixin Conversation
 */
class ConversationResource extends JsonResource
{
    /** Relations the resource renders; eager-load them for lists. */
    public const array RELATIONS = ['contact', 'channel', 'assignee', 'tags'];

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $waiting = $this->status !== ConversationStatus::Closed && $this->last_message_direction === MessageDirection::Inbound;

        return [
            'id' => (string) $this->id,
            'channel_type' => $this->channel_type->value,
            'channel' => $this->whenLoaded('channel', fn () => [
                'id' => (string) $this->channel->id,
                'name' => $this->channel->name,
                'type' => $this->channel->type->value,
                'status' => $this->channel->status->value,
            ]),
            'contact' => $this->whenLoaded('contact', fn () => $this->contact ? [
                'id' => (string) $this->contact->id,
                'name' => $this->contact->display_name,
                'avatar_url' => $this->contact->avatar_url,
                'phone' => $this->contact->phone,
            ] : null),
            'status' => $this->status->value,
            'ai_mode' => $this->ai_mode->value,
            'ai_paused_reason' => $this->ai_paused_reason,
            'handoff_reason' => $this->handoff_reason,
            'handoff_summary' => $this->handoff_summary,
            'handoff_at' => $this->handoff_at?->toIso8601String(),
            'needs_human' => $this->ai_mode->value === 'human' && $waiting,
            'assignee' => $this->whenLoaded('assignee', fn () => $this->assignee ? UserRefResource::make($this->assignee)->resolve() : null),
            'tags' => $this->whenLoaded('tags', fn () => TagResource::collection($this->tags)->resolve()),
            'last_message_preview' => $this->last_message_preview,
            'last_message_direction' => $this->last_message_direction?->value,
            'last_message_at' => $this->last_message_at?->toIso8601String(),
            'waiting_since' => $waiting ? $this->last_message_at?->toIso8601String() : null,
            'unread_count' => (int) $this->unread_count,
            'orders_count' => $this->whenCounted('orders'),
            'window' => MessagingWindow::for($this->resource),
            'summary' => $this->summary,
            'created_at' => $this->created_at?->toIso8601String(),
            'closed_at' => $this->closed_at?->toIso8601String(),
        ];
    }
}
