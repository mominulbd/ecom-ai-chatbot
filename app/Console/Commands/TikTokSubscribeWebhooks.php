<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Enums\ChannelType;
use App\Models\Channel;
use App\Services\TikTok\TikTokClient;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Throwable;

/**
 * TikTok (domain command): registers our callback URL for the app-level webhooks (POST /business/webhook/update/).
 * Run once after the developer app is approved, and again if APP_URL changes.
 */
class TikTokSubscribeWebhooks extends Command
{
    protected $signature = 'tiktok:subscribe-webhooks {--url= : Callback URL (default: APP_URL/webhooks/tiktok)} {--dm : Also subscribe DIRECT_MESSAGE (needs Business Messaging approval)}';

    protected $description = 'Subscribe the TikTok developer app to comment (and optionally DM) webhooks';

    public function handle(TikTokClient $client): int
    {
        if (! $client->configured()) {
            $this->error('TIKTOK_APP_ID / TIKTOK_APP_SECRET are not set.');

            return self::FAILURE;
        }
        $url = (string) ($this->option('url') ?: rtrim((string) config('app.url'), '/').'/webhooks/tiktok');
        $types = $this->option('dm') ? ['COMMENT', 'DIRECT_MESSAGE'] : ['COMMENT'];

        foreach ($types as $type) {
            try {
                $client->subscribeWebhook($type, $url);
                Cache::forever('tiktok:webhook:'.$type, true);
                $this->info("{$type} → {$url}");
            } catch (Throwable $e) {
                $this->error("{$type}: {$e->getMessage()}");

                return self::FAILURE;
            }
        }

        CurrentWorkspace::bypass(fn () => Channel::query()->where('type', ChannelType::Tiktok)->whereNull('disconnected_at')->update(['webhook_subscribed' => true]));

        return self::SUCCESS;
    }
}
