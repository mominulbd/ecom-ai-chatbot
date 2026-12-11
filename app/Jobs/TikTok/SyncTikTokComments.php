<?php

declare(strict_types=1);

namespace App\Jobs\TikTok;

use App\Actions\TikTok\IngestTikTokComment;
use App\Enums\ChannelType;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\Channel;
use App\Services\TikTok\TikTokAccounts;
use App\Services\TikTok\TikTokClient;
use App\Services\TikTok\TikTokVideos;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * Reconcile poll: imports the latest comments on the most recent videos (webhooks can arrive up to ~5 minutes late or
 * be missed). Backfilled comments never trigger AI auto-replies. Kept small because of the Accounts API budget
 * (40 QPM per account per endpoint, 600 QPM app-wide at the Basic level).
 */
class SyncTikTokComments implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 2;

    public int $backoff = 120;

    public function __construct(string $workspaceId, public string $channelId, public int $videos = 5)
    {
        $this->workspaceId = $workspaceId;
    }

    public function handle(TikTokVideos $videos, TikTokClient $client, TikTokAccounts $accounts, IngestTikTokComment $ingest): void
    {
        $channel = Channel::query()->find($this->channelId);
        if ($channel === null || $channel->type !== ChannelType::Tiktok || ! $channel->isLive()) {
            return;
        }

        $page = $videos->page($channel);
        foreach (array_slice($page['videos'], 0, $this->videos) as $video) {
            $comments = $accounts->call($channel, fn (string $token, string $businessId) => $client->listComments($token, $businessId, $video['id']));
            foreach ($comments['comments'] as $c) {
                $c['video_id'] ??= $video['id'];
                $c['comment_action'] = 'insert';
                $ingest->handle($channel, $c, historical: true);
            }
        }

        $channel->forceFill(['health' => ['last_sync_at' => now()->toIso8601String()] + (array) $channel->health])->save();
    }
}
