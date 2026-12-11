<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Actions\Inbox\Realtime;
use App\Enums\ChannelType;
use App\Enums\ReplyActor;
use App\Events\Inbox\CommentUpdated;
use App\Models\Channel;
use App\Models\Comment;
use App\Models\ContactIdentity;
use App\Services\Channels\Data\InboundCommentData;
use App\Services\Meta\Adapters\FacebookCommentsAdapter;
use App\Services\Meta\Adapters\InstagramAdapter;
use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\MetaChannels;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Stores Facebook Page / Instagram comment events (legacy commentAction()):
 *   add (customer)  -> upsert the comment (post preview fetched once per post, best effort)
 *   add (own)       -> a reply by the business: marks the parent's public reply (ours in flight, or an admin
 *                      replying from Meta's UI, recorded as `agent`)
 *   edit            -> update text (customer comments only)
 *   remove          -> delete the row
 *   hide / unhide   -> is_hidden
 * Fires `comment.updated` (App\Events\Inbox\CommentUpdated). Runs inside the channel's workspace context.
 */
final class RecordInboundComment
{
    /** Our own public reply is "in flight" this long after the agent pressed send. */
    private const int IN_FLIGHT_MINUTES = 10;

    public function __construct(private readonly MetaChannels $meta) {}

    public function handle(Channel $channel, InboundCommentData $d): ?Comment
    {
        if ($channel->disconnected_at !== null) {
            return null;
        }

        $comment = match ($d->verb) {
            'add' => $d->isOwn ? $this->ownReply($channel, $d) : $this->upsert($channel, $d),
            'edit' => $d->isOwn ? null : $this->updateText($channel, $d),
            'remove' => $this->remove($channel, $d),
            'hide', 'unhide' => $this->setHidden($channel, $d, $d->verb === 'hide'),
            default => null,
        };

        if ($channel->last_event_at === null || $channel->last_event_at->lt(now()->subMinute())) {
            $channel->forceFill(['last_event_at' => now()])->saveQuietly();
        }

        return $comment;
    }

    private function find(Channel $channel, string $externalId): ?Comment
    {
        return Comment::query()->where('channel_id', $channel->id)->where('external_id', $externalId)->first();
    }

    private function upsert(Channel $channel, InboundCommentData $d): Comment
    {
        $existing = $this->find($channel, $d->commentId);
        $post = $existing === null ? $this->postContext($channel, $d) : null;

        $comment = DB::transaction(function () use ($channel, $d, $existing, $post): Comment {
            $c = $existing ?? new Comment;
            $contactId = $c->contact_id ?? ContactIdentity::query()
                ->where('external_user_id', $d->authorId)
                ->whereIn('channel_type', $channel->type === ChannelType::Instagram ? ['instagram'] : ['messenger'])
                ->value('contact_id');

            $c->forceFill([
                'channel_id' => $channel->id,
                'channel_type' => $channel->type,
                'post_external_id' => $d->postId,
                'post_permalink' => $c->post_permalink ?? $d->permalink ?? $post['permalink'] ?? null,
                'post_preview' => $c->post_preview ?? $d->postPreview ?? $post['preview'] ?? null,
                'post_thumbnail_url' => $c->post_thumbnail_url ?? $d->postThumbnailUrl ?? $post['thumbnail_url'] ?? null,
                'external_id' => $d->commentId,
                'parent_external_id' => $d->parentCommentId,
                'author_external_id' => $d->authorId,
                'author_name' => $d->authorName !== '' ? $d->authorName : ($c->author_name ?? 'Unknown'),
                'contact_id' => $contactId,
                'text' => $d->text,
                'is_own' => false,
                'commented_at' => $c->commented_at ?? $d->occurredAt,
            ])->save();

            Realtime::dispatch(new CommentUpdated($c));

            return $c;
        });

        // AI playbooks (comment → public reply + DM) for brand-new customer comments.
        if ($existing === null && class_exists('App\\Jobs\\Ai\\RunCommentPlaybooks')) {
            $job = 'App\\Jobs\\Ai\\RunCommentPlaybooks';
            dispatch(new $job((string) $comment->id, (string) $comment->workspace_id))->afterCommit();
        }

        return $comment;
    }

    /**
     * @return array{permalink: ?string, preview: ?string, thumbnail_url: ?string}|null
     */
    private function postContext(Channel $channel, InboundCommentData $d): ?array
    {
        $known = Comment::query()->where('channel_id', $channel->id)->where('post_external_id', $d->postId)->whereNotNull('post_preview')->first();
        if ($known !== null) {
            return ['permalink' => $known->post_permalink, 'preview' => $known->post_preview, 'thumbnail_url' => $known->post_thumbnail_url];
        }
        try {
            $cred = ChannelCredentials::fromChannel($channel);
            $adapter = $this->meta->adapter($channel->type);
            if ($adapter instanceof FacebookCommentsAdapter) {
                $p = $adapter->fetchPost($cred, $d->postId);

                return ['permalink' => $p['permalink'], 'preview' => $p['message'], 'thumbnail_url' => $p['picture_url']];
            }
            if ($adapter instanceof InstagramAdapter) {
                $m = $adapter->fetchMedia($cred, $d->postId);

                return ['permalink' => $m['permalink'], 'preview' => $m['caption'], 'thumbnail_url' => $m['thumbnail_url']];
            }
        } catch (Throwable) {
            // best effort
        }

        return null;
    }

    private function ownReply(Channel $channel, InboundCommentData $d): ?Comment
    {
        if ($d->parentCommentId === null) {
            return null; // a post by the page itself, not a reply
        }

        return DB::transaction(function () use ($channel, $d): ?Comment {
            $parent = Comment::query()->where('channel_id', $channel->id)->where('external_id', $d->parentCommentId)->lockForUpdate()->first();
            if ($parent === null || $parent->public_reply_external_id === $d->commentId) {
                return $parent;
            }

            $inFlight = $parent->public_reply_text !== null
                && $parent->public_reply_external_id === null
                && $parent->public_replied_at !== null
                && $parent->public_replied_at->gt(now()->subMinutes(self::IN_FLIGHT_MINUTES));

            $parent->forceFill($inFlight
                ? ['public_reply_external_id' => $d->commentId]
                : [
                    'public_reply_text' => $d->text,
                    'public_reply_by' => ReplyActor::Agent,
                    'public_reply_external_id' => $d->commentId,
                    'public_replied_at' => $d->occurredAt,
                    'error' => null,
                ])->save();

            Realtime::dispatch(new CommentUpdated($parent));

            return $parent;
        });
    }

    private function updateText(Channel $channel, InboundCommentData $d): Comment
    {
        $c = $this->find($channel, $d->commentId);
        if ($c === null) {
            return $this->upsert($channel, $d);
        }
        $c->forceFill(['text' => $d->text])->save();
        Realtime::dispatch(new CommentUpdated($c));

        return $c;
    }

    private function remove(Channel $channel, InboundCommentData $d): null
    {
        $c = $this->find($channel, $d->commentId);
        if ($c !== null) {
            $c->delete();
        } else {
            // A removed reply of ours: clear the parent's external id so the UI does not link to it.
            Comment::query()->where('channel_id', $channel->id)->where('public_reply_external_id', $d->commentId)
                ->update(['public_reply_external_id' => null]);
        }

        return null;
    }

    private function setHidden(Channel $channel, InboundCommentData $d, bool $hidden): ?Comment
    {
        $c = $this->find($channel, $d->commentId);
        if ($c === null || $c->is_hidden === $hidden) {
            return $c;
        }
        $c->forceFill(['is_hidden' => $hidden])->save();
        Realtime::dispatch(new CommentUpdated($c));

        return $c;
    }
}
