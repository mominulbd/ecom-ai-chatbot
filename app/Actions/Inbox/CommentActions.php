<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Actions\Ai\SuggestCommentReply;
use App\Actions\TikTok\TikTokCommentActions;
use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Enums\ReplyActor;
use App\Events\Inbox\CommentUpdated;
use App\Exceptions\DomainException;
use App\Jobs\Channels\HideComment;
use App\Jobs\Channels\ReplyToComment;
use App\Models\Comment;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Comment moderation from the Comments view (legacy comments.service): public reply, private reply (DM opener,
 * one per comment within 7 days), hide / unhide, AI suggestion. The intended state is stored on the comment row
 * first, then App\Jobs\Channels\ReplyToComment / HideComment (CHANNELS) perform the Graph call and write back
 * the external ids or `error`. TikTok comments are delegated to App\Actions\TikTok\TikTokCommentActions (TIKTOK
 * domain): no private replies there.
 */
final class CommentActions
{
    public function reply(Comment $comment, string $text, bool $private): Comment
    {
        if ($tiktok = $this->tiktok($comment)) {
            if ($private) {
                throw DomainException::make('CHANNEL_WINDOW_CLOSED', __('inbox.errors.private_reply_tiktok'), 409);
            }

            return $tiktok->reply($comment, $text);
        }

        $comment = DB::transaction(function () use ($comment, $text, $private): Comment {
            /** @var Comment $c */
            $c = Comment::query()->with('channel')->whereKey($comment->id)->lockForUpdate()->firstOrFail();
            $this->assertActionable($c);

            if ($private) {
                if ($c->private_reply_text !== null && $c->error === null) {
                    throw DomainException::make('CONFLICT', __('inbox.errors.private_reply_used'), 409);
                }
                if (MessagingWindow::privateReplyExpiresAt($c->commented_at)->isPast()) {
                    throw DomainException::make('CHANNEL_WINDOW_CLOSED', __('inbox.errors.private_reply_expired'), 409);
                }
                $c->forceFill(['private_reply_text' => $text, 'private_reply_by' => ReplyActor::Agent, 'private_replied_at' => now(), 'error' => null])->save();
            } else {
                if ($c->public_reply_external_id !== null) {
                    throw DomainException::make('CONFLICT', __('inbox.errors.already_replied'), 409);
                }
                $c->forceFill(['public_reply_text' => $text, 'public_reply_by' => ReplyActor::Agent, 'public_replied_at' => now(), 'public_reply_external_id' => null, 'error' => null])->save();
            }

            Realtime::dispatch(new CommentUpdated($c));

            return $c;
        });

        dispatch(new ReplyToComment((string) $comment->id, $text, $private));

        return $comment;
    }

    public function setHidden(Comment $comment, bool $hidden): Comment
    {
        if ($tiktok = $this->tiktok($comment)) {
            return $tiktok->setHidden($comment, $hidden);
        }

        $this->assertActionable($comment->loadMissing('channel'));
        if ($comment->is_hidden === $hidden && $comment->error === null) {
            return $comment;
        }

        $comment->forceFill(['is_hidden' => $hidden, 'error' => null])->save();
        Audit::record($hidden ? 'comment.hidden' : 'comment.unhidden', $comment);
        Realtime::dispatch(new CommentUpdated($comment));

        dispatch(new HideComment((string) $comment->id, $hidden));

        return $comment;
    }

    /** AI draft via App\Actions\Ai\SuggestCommentReply (AI domain). Nothing is sent or saved. */
    public function suggest(Comment $comment): string
    {
        if ($tiktok = $this->tiktok($comment)) {
            return $tiktok->suggest($comment);
        }

        try {
            return app(SuggestCommentReply::class)->handle($comment);
        } catch (DomainException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw DomainException::make('AI_UNAVAILABLE', __('inbox.errors.ai_unavailable'), 503);
        }
    }

    /** TikTok comments go through the TIKTOK domain's actions. */
    private function tiktok(Comment $c): ?TikTokCommentActions
    {
        if ($c->channel_type !== ChannelType::Tiktok) {
            return null;
        }

        return app(TikTokCommentActions::class);
    }

    private function assertActionable(Comment $c): void
    {
        if ($c->is_own) {
            throw DomainException::make('INVALID_COMMENT', __('inbox.errors.own_comment'), 422);
        }
        $channel = $c->channel;
        if (! $channel || $channel->status === ChannelStatus::Disconnected || $channel->disconnected_at !== null) {
            throw DomainException::make('CHANNEL_DISCONNECTED', __('inbox.errors.channel_disconnected'), 409);
        }
        if ($channel->status === ChannelStatus::NeedsReauth) {
            throw DomainException::make('CHANNEL_NEEDS_REAUTH', __('inbox.errors.channel_needs_reauth'), 409);
        }
    }
}
