<?php

declare(strict_types=1);

namespace App\Actions\TikTok;

use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Enums\ReplyActor;
use App\Exceptions\DomainException;
use App\Jobs\TikTok\HideTikTokComment;
use App\Jobs\TikTok\ReplyToTikTokComment;
use App\Models\Comment;
use App\Services\TikTok\InboxEvents;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Reply / hide / unhide / AI-suggest for TikTok comments. Same contract style as INBOX's CommentActions: the intended
 * state is written to the comment row first, then the outbound job calls TikTok and writes back the external id or
 * `error`.
 *
 * TikTok specifics: one public reply per comment from here (TikTok allows more, but the Comments view tracks one);
 * private replies (comment-to-DM) are not available in Bangladesh; customers' comments can only be hidden, not deleted.
 */
final class TikTokCommentActions
{
    public function reply(Comment $comment, string $text, ReplyActor $actor = ReplyActor::Agent): Comment
    {
        $text = trim($text);
        if ($text === '') {
            throw DomainException::make('VALIDATION_FAILED', __('tiktok.errors.reply_empty'), 422, ['text' => [__('tiktok.errors.reply_empty')]]);
        }

        $comment = DB::transaction(function () use ($comment, $text, $actor): Comment {
            /** @var Comment $c */
            $c = Comment::query()->with('channel')->whereKey($comment->id)->lockForUpdate()->firstOrFail();
            self::assertActionable($c);

            if ($c->public_reply_external_id !== null) {
                throw DomainException::make('CONFLICT', __('tiktok.errors.already_replied'), 409);
            }

            $c->forceFill([
                'public_reply_text' => $text,
                'public_reply_by' => $actor,
                'public_replied_at' => now(),
                'public_reply_external_id' => null,
                'error' => null,
            ])->save();

            Audit::record('tiktok.comment_replied', $c, ['by' => $actor->value]);
            InboxEvents::fire('CommentUpdated', $c);

            return $c;
        });

        ReplyToTikTokComment::dispatch((string) $comment->workspace_id, (string) $comment->id, $text);

        return $comment;
    }

    public function setHidden(Comment $comment, bool $hidden): Comment
    {
        $comment->loadMissing('channel');
        self::assertActionable($comment);

        if ($comment->is_hidden !== $hidden || $comment->error !== null) {
            $comment->forceFill(['is_hidden' => $hidden, 'error' => null])->save();
            Audit::record($hidden ? 'tiktok.comment_hidden' : 'tiktok.comment_unhidden', $comment);
            InboxEvents::fire('CommentUpdated', $comment);
            HideTikTokComment::dispatch((string) $comment->workspace_id, (string) $comment->id, $hidden);
        }

        return $comment;
    }

    /** AI draft via App\Actions\Ai\SuggestCommentReply (AI domain). Nothing is sent or saved. */
    public function suggest(Comment $comment): string
    {
        self::assertTikTok($comment);
        $action = 'App\\Actions\\Ai\\SuggestCommentReply';
        if (! class_exists($action)) {
            throw DomainException::make('AI_UNAVAILABLE', __('tiktok.errors.ai_unavailable'), 503);
        }

        try {
            return trim((string) app($action)->handle($comment));
        } catch (DomainException $e) {
            throw $e;
        } catch (Throwable $e) {
            report($e);
            throw DomainException::make('AI_UNAVAILABLE', __('tiktok.errors.ai_unavailable'), 503);
        }
    }

    public static function assertTikTok(Comment $c): void
    {
        if ($c->channel_type !== ChannelType::Tiktok) {
            throw DomainException::make('NOT_FOUND', __('tiktok.errors.not_tiktok_comment'), 404);
        }
    }

    private static function assertActionable(Comment $c): void
    {
        self::assertTikTok($c);
        if ($c->is_own) {
            throw DomainException::make('INVALID_COMMENT', __('tiktok.errors.own_comment'), 422);
        }
        $channel = $c->channel;
        if (! $channel || $channel->status === ChannelStatus::Disconnected || $channel->disconnected_at !== null) {
            throw DomainException::make('CHANNEL_DISCONNECTED', __('tiktok.errors.channel_disconnected'), 409);
        }
        if ($channel->status === ChannelStatus::NeedsReauth) {
            throw DomainException::make('CHANNEL_NEEDS_REAUTH', __('tiktok.errors.channel_needs_reauth'), 409);
        }
    }
}
