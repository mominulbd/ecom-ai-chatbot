<?php

declare(strict_types=1);

namespace App\Http\Resources\Inbox;

use App\Actions\Inbox\MessagingWindow;
use App\Enums\ChannelType;
use App\Models\Comment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * FB Page / Instagram comment with its public and private (DM) reply state.
 * `private_reply_allowed` follows Meta's rule: one private reply per comment, within 7 days.
 *
 * @mixin Comment
 */
class CommentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $expires = MessagingWindow::privateReplyExpiresAt($this->commented_at);
        $privateSent = $this->private_reply_text !== null && $this->error === null;

        return [
            'id' => (string) $this->id,
            'channel_type' => $this->channel_type->value,
            'channel_id' => (string) $this->channel_id,
            'channel_name' => $this->whenLoaded('channel', fn () => $this->channel?->name),
            'post' => [
                'external_id' => $this->post_external_id,
                'permalink' => $this->post_permalink,
                'preview' => $this->post_preview,
                'thumbnail_url' => $this->post_thumbnail_url,
            ],
            'external_id' => $this->external_id,
            'parent_external_id' => $this->parent_external_id,
            'author' => [
                'external_id' => $this->author_external_id,
                'name' => $this->author_name,
                'contact_id' => $this->contact_id,
            ],
            'text' => $this->text,
            'intent' => $this->intent,
            'is_hidden' => (bool) $this->is_hidden,
            'public_reply' => $this->public_reply_text !== null ? [
                'text' => $this->public_reply_text,
                'by' => $this->public_reply_by->value ?? 'agent',
                'at' => ($this->public_replied_at ?? $this->updated_at)?->toIso8601String(),
                'external_id' => $this->public_reply_external_id,
            ] : null,
            'private_reply' => $this->private_reply_text !== null ? [
                'text' => $this->private_reply_text,
                'by' => $this->private_reply_by->value ?? 'agent',
                'at' => ($this->private_replied_at ?? $this->updated_at)?->toIso8601String(),
                'conversation_id' => $this->private_reply_conversation_id,
            ] : null,
            'private_reply_allowed' => $this->channel_type !== ChannelType::Tiktok && ! $privateSent && $expires->isFuture(),
            'private_reply_expires_at' => $expires->toIso8601String(),
            'error' => $this->error,
            'commented_at' => $this->commented_at->toIso8601String(),
        ];
    }
}
