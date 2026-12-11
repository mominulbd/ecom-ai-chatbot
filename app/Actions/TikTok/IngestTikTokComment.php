<?php

declare(strict_types=1);

namespace App\Actions\TikTok;

use App\Enums\ChannelType;
use App\Jobs\TikTok\AutoReplyTikTokComment;
use App\Models\Channel;
use App\Models\Comment;
use App\Models\ContactIdentity;
use App\Services\TikTok\ContractBridge;
use App\Services\TikTok\InboxEvents;
use App\Services\TikTok\TikTokAccounts;
use App\Services\TikTok\TikTokClient;
use App\Services\TikTok\TikTokVideos;
use Carbon\CarbonImmutable;
use Throwable;

/**
 * Persists one TikTok comment event (`comment.update` webhook or a reconcile poll) idempotently by
 * (channel_id, external_id).
 *
 * New comments go through CHANNELS' App\Actions\Channels\RecordInboundComment when it exists (built via
 * ContractBridge); otherwise they are written to `comments` directly and, when the account's reply mode is `auto`,
 * AutoReplyTikTokComment drafts and posts an AI reply (App\Actions\Ai\SuggestCommentReply).
 *
 * comment_action handling: insert = create; delete = keep the row, mark hidden with error "deleted_on_tiktok";
 * set_to_hidden / set_to_friends_only = is_hidden true; set_to_public = is_hidden false.
 */
final class IngestTikTokComment
{
    public function __construct(
        private readonly TikTokClient $client,
        private readonly TikTokAccounts $accounts,
        private readonly TikTokVideos $videos,
    ) {}

    /**
     * @param  array{comment_id?: ?string, video_id?: ?string, parent_comment_id?: ?string, comment_type?: ?string, comment_action?: ?string, text?: ?string, unique_identifier?: ?string, username?: ?string, display_name?: ?string, profile_image?: ?string, timestamp?: int|string|null, create_time?: int|string|null, status?: ?string, owner?: ?bool}  $e
     */
    public function handle(Channel $channel, array $e, bool $historical = false): ?Comment
    {
        $commentId = (string) ($e['comment_id'] ?? '');
        $videoId = (string) ($e['video_id'] ?? '');
        if ($commentId === '' || $videoId === '') {
            return null;
        }
        $action = (string) ($e['comment_action'] ?? 'insert');

        // Our own replies come back through the webhook: never treat them as customer comments.
        if (Comment::query()->where('channel_id', $channel->id)->where('public_reply_external_id', $commentId)->exists()) {
            return null;
        }

        $existing = Comment::query()->where('channel_id', $channel->id)->where('external_id', $commentId)->first();

        if ($existing !== null) {
            return $this->applyVisibility($existing, $action, $e);
        }
        if ($action === 'delete') {
            return null;
        }

        $e = $this->enrich($channel, $e);
        $video = $this->videos->find($channel, $videoId);
        $at = self::time($e['timestamp'] ?? $e['create_time'] ?? null);
        $author = (string) ($e['unique_identifier'] ?? $e['user_id'] ?? '');
        $name = trim((string) ($e['display_name'] ?? '')) ?: (isset($e['username']) ? '@'.ltrim((string) $e['username'], '@') : __('tiktok.unknown_user'));
        // Comments written by the seller's own account (e.g. replies typed in the TikTok app).
        $isOwn = $channel->username !== null && isset($e['username'])
            && strcasecmp(ltrim((string) $e['username'], '@'), (string) $channel->username) === 0;
        $hidden = in_array($action, ['set_to_hidden', 'set_to_friends_only'], true) || strtoupper((string) ($e['status'] ?? '')) === 'HIDDEN';
        $text = (string) ($e['text'] ?? '');

        $recorded = $historical || ! config('services.tiktok.use_channels_recorder') ? null : ContractBridge::call('App\\Actions\\Channels\\RecordInboundComment', $channel, [
            'channel' => ChannelType::Tiktok->value,
            'verb' => 'add',
            'commentId' => $commentId,
            'parentCommentId' => $e['parent_comment_id'] ?? null,
            'postId' => $videoId,
            'authorId' => $author,
            'authorName' => $name,
            'text' => $text,
            'isOwn' => $isOwn,
            'live' => false,
            'permalink' => $video['share_url'] ?? null,
            'attachmentUrl' => null,
            'mediaProductType' => 'TIKTOK_VIDEO',
            'occurredAt' => $at,
            'commentedAt' => $at,
        ]);

        if ($recorded instanceof Comment) {
            $this->fillTikTokContext($recorded, $video, $hidden);

            return $recorded;
        }

        $comment = Comment::query()->firstOrCreate(
            ['channel_id' => $channel->id, 'external_id' => $commentId],
            [
                'channel_type' => ChannelType::Tiktok,
                'post_external_id' => $videoId,
                'post_permalink' => $video['share_url'] ?? null,
                'post_preview' => $video['caption'] ?? null,
                'post_thumbnail_url' => $video['thumbnail_url'] ?? null,
                'parent_external_id' => isset($e['parent_comment_id']) && $e['parent_comment_id'] !== '' ? (string) $e['parent_comment_id'] : null,
                'author_external_id' => $author !== '' ? $author : 'unknown',
                'author_name' => mb_substr($name, 0, 255),
                'contact_id' => $author !== '' ? ContactIdentity::query()->where('channel_id', $channel->id)->where('external_user_id', $author)->value('contact_id') : null,
                'text' => $text,
                'is_hidden' => $hidden,
                'is_own' => $isOwn,
                'commented_at' => $at,
            ],
        );

        if ($comment->wasRecentlyCreated) {
            $channel->forceFill(['last_event_at' => now()])->save();
            InboxEvents::fire('CommentCreated', $comment);
            InboxEvents::fire('CommentUpdated', $comment);

            $mode = (string) (($channel->settings ?? [])['comment_reply_mode'] ?? 'draft');
            if (! $historical && ! $isOwn && ! $hidden && $channel->ai_enabled && $mode === 'auto' && $text !== '') {
                AutoReplyTikTokComment::dispatch((string) $comment->workspace_id, (string) $comment->id)->afterCommit();
            }
        }

        return $comment;
    }

    /**
     * @param  array<string, mixed>  $e
     */
    private function applyVisibility(Comment $comment, string $action, array $e): Comment
    {
        $changes = match ($action) {
            'delete' => ['is_hidden' => true, 'error' => 'deleted_on_tiktok'],
            'set_to_hidden', 'set_to_friends_only' => ['is_hidden' => true],
            'set_to_public' => ['is_hidden' => false, 'error' => $comment->error === 'deleted_on_tiktok' ? null : $comment->error],
            default => [],
        };
        if (($e['text'] ?? '') !== '' && $comment->text === '') {
            $changes['text'] = (string) $e['text'];
        }
        if ($changes !== []) {
            $comment->forceFill($changes)->save();
            InboxEvents::fire('CommentUpdated', $comment);
        }

        return $comment;
    }

    /**
     * Webhook payloads carry no author name and (before the 2026 change) sometimes no text: fetch the comment.
     *
     * @param  array<string, mixed>  $e
     * @return array<string, mixed>
     */
    private function enrich(Channel $channel, array $e): array
    {
        if (! empty($e['display_name']) || ! empty($e['username'])) {
            return $e;
        }

        try {
            $page = $this->accounts->call($channel, fn (string $token, string $businessId) => $this->client->listComments(
                $token, $businessId, (string) $e['video_id'], [(string) $e['comment_id']],
            ));
            foreach ($page['comments'] as $c) {
                if ((string) ($c['comment_id'] ?? '') === (string) $e['comment_id']) {
                    return array_filter($c, static fn ($v) => $v !== null && $v !== '') + $e;
                }
            }
        } catch (Throwable $ex) {
            report($ex);
        }

        return $e;
    }

    /**
     * @param  array<string, mixed>|null  $video
     */
    private function fillTikTokContext(Comment $comment, ?array $video, bool $hidden): void
    {
        $comment->forceFill(array_filter([
            'post_permalink' => $comment->post_permalink ?? ($video['share_url'] ?? null),
            'post_preview' => $comment->post_preview ?? ($video['caption'] ?? null),
            'post_thumbnail_url' => $comment->post_thumbnail_url ?? ($video['thumbnail_url'] ?? null),
        ], static fn ($v) => $v !== null) + ($hidden ? ['is_hidden' => true] : []))->save();
    }

    /** TikTok sends seconds (create_time) or milliseconds (webhook timestamp). */
    public static function time(mixed $value): CarbonImmutable
    {
        if (is_numeric($value)) {
            $n = (int) $value;

            return CarbonImmutable::createFromTimestampUTC($n > 100_000_000_000 ? intdiv($n, 1000) : $n);
        }

        return CarbonImmutable::now();
    }
}
