<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Jobs\TikTok\SyncTikTokComments;
use App\Models\Channel;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Console\Command;

/**
 * TikTok (domain command): queues a reconcile poll for every live TikTok channel (missed / late webhooks).
 */
class TikTokSyncComments extends Command
{
    protected $signature = 'tiktok:sync-comments {--videos=3 : Newest videos per account}';

    protected $description = 'Queue a TikTok comment reconcile poll for every live TikTok channel';

    public function handle(): int
    {
        $channels = CurrentWorkspace::bypass(fn () => Channel::query()
            ->where('type', ChannelType::Tiktok)->where('status', ChannelStatus::Active)->whereNull('disconnected_at')
            ->get(['id', 'workspace_id']));

        foreach ($channels as $c) {
            SyncTikTokComments::dispatch((string) $c->workspace_id, (string) $c->id, (int) $this->option('videos'));
        }
        $this->info('Queued '.count($channels).' TikTok sync job(s).');

        return self::SUCCESS;
    }
}
