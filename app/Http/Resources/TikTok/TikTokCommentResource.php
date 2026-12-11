<?php

declare(strict_types=1);

namespace App\Http\Resources\TikTok;

use App\Models\Comment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A comment on one of the seller's TikTok videos. `private_reply_allowed` is always false: TikTok's comment-to-DM is
 * not available for Bangladesh accounts. `deleted` = the author deleted it on TikTok (row kept for history).
 *
 * @mixin Comment
 */
class TikTokCommentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $state = match (true) {
            $this->error !== null && $this->error !== 'deleted_on_tiktok' => 'failed',
            $this->public_reply_text !== null && $this->public_reply_external_id === null => 'sending',
            $this->public_reply_text !== null => 'replied',
            default => 'unreplied',
        };

        return [
            'id' => (string) $this->id,
            'channel_id' => (string) $this->channel_id,
            'video' => [
                'id' => $this->post_external_id,
                'share_url' => $this->post_permalink,
                'caption' => $this->post_preview,
                'thumbnail_url' => $this->post_thumbnail_url,
            ],
            'external_id' => $this->external_id,
            'parent_external_id' => $this->parent_external_id,
            'author' => [
                'unique_identifier' => $this->author_external_id,
                'name' => $this->author_name,
                'contact_id' => $this->contact_id,
            ],
            'text' => $this->text,
            'is_hidden' => (bool) $this->is_hidden,
            'is_own' => (bool) $this->is_own,
            'deleted' => $this->error === 'deleted_on_tiktok',
            'state' => $state,
            'public_reply' => $this->public_reply_text !== null ? [
                'text' => $this->public_reply_text,
                'by' => $this->public_reply_by->value ?? 'agent',
                'at' => $this->public_replied_at?->toIso8601String(),
                'external_id' => $this->public_reply_external_id,
            ] : null,
            'private_reply_allowed' => false,
            'error' => $this->error === 'deleted_on_tiktok' ? null : $this->error,
            'commented_at' => $this->commented_at->toIso8601String(),
        ];
    }
}
