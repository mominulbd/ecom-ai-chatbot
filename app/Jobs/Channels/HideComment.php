<?php

declare(strict_types=1);

namespace App\Jobs\Channels;

use App\Actions\Channels\ChannelStatusUpdater;
use App\Actions\Inbox\Realtime;
use App\Enums\ChannelStatus;
use App\Events\Inbox\CommentUpdated;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\Channel;
use App\Models\Comment;
use App\Services\Channels\SendRateLimiter;
use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use App\Services\Meta\MetaChannels;
use App\Services\TikTok\TikTokAdapter;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * Hides / unhides a comment on Facebook or Instagram (queue 'outbound'). The caller stored the intended
 * `is_hidden` optimistically; when the platform call fails for good it is reverted and `error` is set.
 */
class HideComment implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 5;

    /** @var list<int> */
    public array $backoff = [5, 30, 120];

    public function __construct(public string $commentId, public bool $hide = true)
    {
        $this->workspaceId = (string) (CurrentWorkspace::id()
            ?? CurrentWorkspace::bypass(fn () => Comment::query()->whereKey($commentId)->value('workspace_id')));
        $this->onQueue('outbound');
    }

    public function handle(MetaChannels $meta, SendRateLimiter $limiter, ChannelStatusUpdater $channels): void
    {
        $c = Comment::query()->find($this->commentId);
        $channel = $c ? Channel::query()->find($c->channel_id) : null;
        if ($c === null || $channel === null) {
            return;
        }
        if ($channel->status !== ChannelStatus::Active || $channel->disconnected_at !== null) {
            $this->revert($c, 'channel_'.$channel->status->value);

            return;
        }
        $wait = $limiter->acquire('comment_reply', (string) $channel->id);
        if ($wait > 0) {
            $this->release($wait);

            return;
        }

        try {
            $adapter = $meta->adapter($channel->type);
            $adapter instanceof TikTokAdapter
                ? $adapter->hideCommentFor($channel, $c, $this->hide)
                : $adapter->hideComment(ChannelCredentials::fromChannel($channel), $c->external_id, $this->hide);
        } catch (MetaApiException $e) {
            if (in_array($e->kind, [MetaErrorKind::RateLimited, MetaErrorKind::Temporary], true) && $this->attempts() < 4) {
                $this->release(max(5, (int) ($e->retryAfterSeconds ?? 30)));

                return;
            }
            if (in_array($e->kind, [MetaErrorKind::TokenInvalid, MetaErrorKind::Permission], true)) {
                $channels->needsReauth($channel, 'token_invalid', $e->shortCode().' '.$e->getMessage());
            }
            $this->revert($c, $e->errorCode().': '.$e->shortCode());

            return;
        }

        if ($c->is_hidden !== $this->hide || $c->error !== null) {
            $c->forceFill(['is_hidden' => $this->hide, 'error' => null])->save();
            Realtime::dispatch(new CommentUpdated($c));
        }
    }

    private function revert(Comment $c, string $error): void
    {
        $c->forceFill(['is_hidden' => ! $this->hide, 'error' => mb_substr($error, 0, 500)])->save();
        Realtime::dispatch(new CommentUpdated($c));
    }
}
