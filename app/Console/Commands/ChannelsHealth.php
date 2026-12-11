<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Actions\Channels\CheckChannelHealth;
use App\Enums\ChannelType;
use App\Models\Channel;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Console\Command;
use Throwable;

/**
 * Hourly channel health sweep (CHANNELS): token validity, webhook subscription (auto re-subscribe), WhatsApp
 * quality; flags needs_reauth and broadcasts `channel.updated` on change.
 */
class ChannelsHealth extends Command
{
    protected $signature = 'channels:health {--channel= : Only this channel id}';

    protected $description = 'Check Meta channel tokens and webhook subscriptions';

    public function handle(CheckChannelHealth $check): int
    {
        $channels = CurrentWorkspace::bypass(fn () => Channel::query()->whereNull('disconnected_at')
            ->whereIn('type', [ChannelType::Messenger->value, ChannelType::FbComments->value, ChannelType::Instagram->value, ChannelType::Whatsapp->value])
            ->when($this->option('channel'), fn ($q, $id) => $q->whereKey($id))
            ->get());

        $failed = 0;
        foreach ($channels as $channel) {
            try {
                CurrentWorkspace::runAs((string) $channel->workspace_id, fn () => $check->handle($channel));
            } catch (Throwable $e) {
                $failed++;
                report($e);
            }
        }
        $this->info("Checked {$channels->count()} channel(s), {$failed} error(s).");

        return self::SUCCESS;
    }
}
