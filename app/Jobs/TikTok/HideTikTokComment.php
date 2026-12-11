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
 * Hides / unhides a comment on TikTok (/business/comment/hide/, action HIDE|UNHIDE). The intended state is already
 * on the row; on a permanent failure the row is reverted and `error` is set. Queue `outbound`.
 */
class HideTikTokComment implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 4;

    /** @var list<int> */
    public array $backoff = [10, 60, 300];

    public function __construct(string $workspaceId, public string $commentId, public bool $hide)
    {
        $this->workspaceId = $workspaceId;
        $this->onQueue('outbound');
    }

    public function handle(TikTokAdapter $adapter): void
    {
        $comment = Comment::query()->with('channel')->find($this->commentId);
        if ($comment === null || $comment->channel_type !== ChannelType::Tiktok || $comment->channel === null) {
            return;
        }

        try {
            $adapter->hideCommentFor($comment->channel, $comment, $this->hide);
        } catch (MetaApiException $e) {
            if ($e->retryable() && $this->attempts() < $this->tries) {
                $this->release($e->retryAfterSeconds ?? $this->backoff[min($this->attempts() - 1, count($this->backoff) - 1)]);

                return;
            }
            $comment->forceFill(['is_hidden' => ! $this->hide, 'error' => mb_substr($e->getMessage(), 0, 500)])->save();
            InboxEvents::fire('CommentUpdated', $comment);
        }
    }
}
