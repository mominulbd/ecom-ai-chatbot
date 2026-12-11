<?php

declare(strict_types=1);

namespace App\Jobs\TikTok;

use App\Enums\ChannelType;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\Comment;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\TikTok\InboxEvents;
use App\Services\TikTok\TikTokAdapter;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * Posts a public reply on TikTok (/business/comment/reply/create/) for a comment whose intended reply is already
 * stored (TikTokCommentActions::reply). Writes back public_reply_external_id, or `error` when TikTok refuses.
 * Same contract style as App\Jobs\Channels\ReplyToComment (queue `outbound`), minus private replies (not in BD).
 */
class ReplyToTikTokComment implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 4;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(string $workspaceId, public string $commentId, public string $text)
    {
        $this->workspaceId = $workspaceId;
        $this->onQueue('outbound');
    }

    public function handle(TikTokAdapter $adapter): void
    {
        $comment = Comment::query()->with('channel')->find($this->commentId);
        if ($comment === null || $comment->channel_type !== ChannelType::Tiktok || $comment->public_reply_external_id !== null || $comment->channel === null) {
            return;
        }

        try {
            $replyId = $adapter->replyToCommentFor($comment->channel, $comment, $this->text);
        } catch (MetaApiException $e) {
            if ($e->retryable() && $this->attempts() < $this->tries) {
                $this->release($e->retryAfterSeconds ?? $this->backoff[min($this->attempts() - 1, count($this->backoff) - 1)]);

                return;
            }
            $comment->forceFill(['error' => mb_substr($e->getMessage(), 0, 500)])->save();
            InboxEvents::fire('CommentUpdated', $comment);

            return;
        }

        $comment->forceFill([
            'public_reply_external_id' => $replyId,
            'public_reply_text' => $this->text,
            'public_replied_at' => now(),
            'error' => null,
        ])->save();
        InboxEvents::fire('CommentUpdated', $comment);
    }
}
