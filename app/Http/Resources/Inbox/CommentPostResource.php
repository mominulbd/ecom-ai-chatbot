<?php

declare(strict_types=1);

namespace App\Http\Resources\Inbox;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

/**
 * One post that has customer comments (aggregate row from App\Actions\Inbox\ListCommentPosts).
 */
class CommentPostResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $r = (object) $this->resource;

        return [
            'external_id' => $r->post_external_id,
            'channel_type' => $r->channel_type,
            'channel_id' => (string) $r->channel_id,
            'channel_name' => $r->channel_name,
            'permalink' => $r->permalink,
            'preview' => $r->preview,
            'thumbnail_url' => $r->thumbnail_url,
            'total_comments' => (int) $r->total_comments,
            'unreplied_comments' => (int) $r->unreplied_comments,
            'hidden_comments' => (int) $r->hidden_comments,
            'last_comment_at' => $r->last_comment_at ? Carbon::parse($r->last_comment_at)->toIso8601String() : null,
        ];
    }
}
