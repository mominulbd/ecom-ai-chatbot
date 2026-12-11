<?php

declare(strict_types=1);

namespace App\Jobs\TikTok;

use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Models\Channel;
use App\Services\TikTok\TikTokAccounts;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

/**
 * Scheduled (hourly): renews TikTok access tokens (24 h lifetime) that expire within the next 2 hours, for every
 * live TikTok channel. A rejected refresh flips the channel to needs_reauth (the UI then asks to reconnect).
 */
class RefreshTikTokTokens implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function handle(TikTokAccounts $accounts): void
    {
        $channels = CurrentWorkspace::bypass(fn () => Channel::query()
            ->where('type', ChannelType::Tiktok)
            ->where('status', ChannelStatus::Active)
            ->whereNull('disconnected_at')
            ->whereNotNull('refresh_token')
            ->where(fn ($q) => $q->whereNull('token_expires_at')->orWhere('token_expires_at', '<', now()->addHours(2)))
            ->get());

        foreach ($channels as $channel) {
            CurrentWorkspace::runAs($channel->workspace_id, function () use ($accounts, $channel): void {
                try {
                    $accounts->refresh($channel, force: true);
                } catch (Throwable $e) {
                    report($e);
                }
            });
        }
    }
}
