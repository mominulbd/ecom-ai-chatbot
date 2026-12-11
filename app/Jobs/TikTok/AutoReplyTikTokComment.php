<?php

declare(strict_types=1);

namespace App\Jobs\TikTok;

use App\Actions\TikTok\TikTokCommentActions;
use App\Enums\ReplyActor;
use App\Exceptions\DomainException;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\Comment;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * AI public reply for a new TikTok comment when the account's reply mode is `auto` (queue `ai`). The text comes from
 * the AI domain's App\Actions\Ai\SuggestCommentReply (persona, knowledge, guardrails); an empty suggestion means the
 * AI chose not to answer (e.g. spam or a question for a human).
 */
class AutoReplyTikTokComment implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 2;

    public int $backoff = 30;

    public function __construct(string $workspaceId, public string $commentId)
    {
        $this->workspaceId = $workspaceId;
        $this->onQueue('ai');
    }

    public function handle(TikTokCommentActions $actions): void
    {
        $comment = Comment::query()->with('channel')->find($this->commentId);
        if ($comment === null || $comment->public_reply_text !== null || $comment->is_hidden || $comment->channel === null
            || ! $comment->channel->ai_enabled || (($comment->channel->settings ?? [])['comment_reply_mode'] ?? 'draft') !== 'auto') {
            return;
        }

        try {
            $text = $actions->suggest($comment);
            if ($text !== '') {
                $actions->reply($comment, $text, ReplyActor::Ai);
            }
        } catch (DomainException $e) {
            report($e);
        }
    }
}
