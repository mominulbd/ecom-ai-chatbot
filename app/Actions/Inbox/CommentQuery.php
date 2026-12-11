<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Models\Comment;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use stdClass;

/**
 * Comments view queries (customer comments only, never the page's own).
 * Comment filters: status (all | unreplied | replied | ai_replied | hidden | failed), channel (fb_comments | instagram),
 * channel_id, post (post external id), q.
 */
final class CommentQuery
{
    /**
     * @param  array<string, mixed>  $f
     * @return Builder<Comment>
     */
    public function comments(array $f): Builder
    {
        $q = Comment::query()->with('channel')->where('is_own', false);

        match ($f['status'] ?? 'all') {
            'unreplied' => $q->whereNull('public_reply_text')->whereNull('private_reply_text')->where('is_hidden', false),
            'replied' => $q->where(fn ($w) => $w->whereNotNull('public_reply_text')->orWhereNotNull('private_reply_text')),
            'ai_replied' => $q->where(fn ($w) => $w->where('public_reply_by', 'ai')->orWhere('private_reply_by', 'ai')),
            'hidden' => $q->where('is_hidden', true),
            'failed' => $q->whereNotNull('error'),
            default => null,
        };

        $this->common($q, $f);
        $q->when($f['post'] ?? null, fn ($q, $v) => $q->where('post_external_id', $v));

        if (filled($f['q'] ?? null)) {
            $term = '%'.str_replace(['%', '_'], ['\%', '\_'], trim((string) $f['q'])).'%';
            $q->where(fn ($w) => $w->where('text', 'ilike', $term)->orWhere('author_name', 'ilike', $term));
        }

        return $q->orderByDesc('commented_at')->orderByDesc('id');
    }

    /**
     * Post rail: one row per post with customer comments, newest activity first.
     *
     * @param  array<string, mixed>  $f
     * @return Collection<int, stdClass>
     */
    public function posts(array $f, int $limit = 100): Collection
    {
        $q = Comment::query()->where('comments.is_own', false)
            ->join('channels', 'channels.id', '=', 'comments.channel_id')
            ->groupBy('comments.post_external_id', 'comments.channel_type', 'comments.channel_id')
            ->select([
                'comments.post_external_id', 'comments.channel_type', 'comments.channel_id',
                DB::raw('max(channels.name) as channel_name'),
                DB::raw('max(comments.post_permalink) as permalink'),
                DB::raw('max(comments.post_preview) as preview'),
                DB::raw('max(comments.post_thumbnail_url) as thumbnail_url'),
                DB::raw('count(*) as total_comments'),
                DB::raw('count(*) filter (where comments.public_reply_text is null and comments.private_reply_text is null and not comments.is_hidden) as unreplied_comments'),
                DB::raw('count(*) filter (where comments.is_hidden) as hidden_comments'),
                DB::raw('max(comments.commented_at) as last_comment_at'),
            ]);

        $q->when($f['channel'] ?? null, fn ($q, $v) => $q->where('comments.channel_type', $v))
            ->when($f['channel_id'] ?? null, fn ($q, $v) => $q->where('comments.channel_id', $v));
        if (filled($f['post_q'] ?? null)) {
            $q->where('comments.post_preview', 'ilike', '%'.str_replace(['%', '_'], ['\%', '\_'], trim((string) $f['post_q'])).'%');
        }

        return $q->orderByDesc(DB::raw('max(comments.commented_at)'))->limit($limit)->toBase()->get();
    }

    /**
     * Header stats + tab counts.
     *
     * @return array<string, int>
     */
    public function stats(): array
    {
        $r = Comment::query()->where('is_own', false)->selectRaw(<<<'SQL'
            count(*) as all_count,
            count(*) filter (where commented_at >= now() - interval '1 day') as today,
            count(*) filter (where public_reply_text is null and private_reply_text is null and not is_hidden) as unreplied,
            count(*) filter (where public_reply_by = 'ai' or private_reply_by = 'ai') as ai_replied,
            count(*) filter (where public_reply_text is not null or private_reply_text is not null) as replied,
            count(*) filter (where is_hidden) as hidden,
            count(*) filter (where error is not null) as failed,
            count(*) filter (where private_reply_text is not null) as dm_sent,
            count(*) filter (where channel_type = 'fb_comments') as facebook,
            count(*) filter (where channel_type = 'instagram') as instagram
            SQL)->toBase()->first();

        return collect((array) $r)->map(fn ($v) => (int) $v)->all();
    }

    /**
     * @param  Builder<Comment>  $q
     * @param  array<string, mixed>  $f
     */
    private function common(Builder $q, array $f): void
    {
        $q->when($f['channel'] ?? null, fn ($q, $v) => $q->where('channel_type', $v))
            ->when($f['channel_id'] ?? null, fn ($q, $v) => $q->where('channel_id', $v));
    }
}
