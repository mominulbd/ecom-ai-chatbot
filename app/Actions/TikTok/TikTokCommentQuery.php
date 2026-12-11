<?php

declare(strict_types=1);

namespace App\Actions\TikTok;

use App\Enums\ChannelType;
use App\Models\Comment;
use Illuminate\Database\Eloquent\Builder;

/**
 * Stored TikTok comments, newest first. Filters: status all | unreplied | replied | hidden | failed; video = video id.
 */
final class TikTokCommentQuery
{
    /**
     * @param  array{status?: string, video?: string}  $filters
     * @return Builder<Comment>
     */
    public function handle(array $filters = []): Builder
    {
        return Comment::query()
            ->where('channel_type', ChannelType::Tiktok)
            ->where('is_own', false)
            ->when($filters['video'] ?? null, fn (Builder $q, string $v) => $q->where('post_external_id', $v))
            ->when($filters['status'] ?? 'all', function (Builder $q, string $status): void {
                match ($status) {
                    'unreplied' => $q->whereNull('public_reply_text')->where('is_hidden', false),
                    'replied' => $q->whereNotNull('public_reply_text'),
                    'hidden' => $q->where('is_hidden', true),
                    'failed' => $q->whereNotNull('error')->where('error', '!=', 'deleted_on_tiktok'),
                    default => null,
                };
            })
            ->orderByDesc('commented_at')
            ->orderByDesc('id');
    }
}
