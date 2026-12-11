<?php

declare(strict_types=1);

namespace App\Actions\TikTok;

use App\Enums\ChannelStatus;
use App\Models\Channel;
use App\Services\TikTok\TikTokClient;
use App\Support\Audit;
use Throwable;

/**
 * Revokes the TikTok token (best effort) and marks the channel disconnected. History (comments, conversations) is
 * kept; tokens are wiped.
 */
final class DisconnectTikTok
{
    public function __construct(private readonly TikTokClient $client) {}

    public function handle(Channel $channel): Channel
    {
        $token = $channel->access_token;
        if (is_string($token) && $token !== '' && $this->client->configured()) {
            try {
                $this->client->revoke($token);
            } catch (Throwable $e) {
                report($e);
            }
        }

        $channel->forceFill([
            'status' => ChannelStatus::Disconnected,
            'access_token' => null,
            'refresh_token' => null,
            'token_expires_at' => null,
            'refresh_token_expires_at' => null,
            'webhook_subscribed' => false,
            'disconnected_at' => now(),
        ])->save();

        Audit::record('tiktok.disconnected', $channel);

        return $channel;
    }
}
