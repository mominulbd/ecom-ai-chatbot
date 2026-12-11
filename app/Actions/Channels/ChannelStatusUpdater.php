<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Actions\Inbox\Realtime;
use App\Enums\ChannelStatus;
use App\Events\Channels\ChannelStatusChanged;
use App\Models\Channel;
use App\Services\Channels\ChannelHealth;
use Illuminate\Support\Facades\Log;

/**
 * The single place that flips a channel's status/health, so every change is broadcast once on
 * workspace.{id} as `channel.updated`.
 */
final class ChannelStatusUpdater
{
    /**
     * Token revoked / expired / permission removed / app removed: the owner must reconnect.
     * The token is kept (encrypted) until reconnect unless `$wipeToken`.
     */
    public function needsReauth(Channel $channel, string $issue, ?string $error = null, bool $wipeToken = false): void
    {
        $health = (array) ($channel->health ?? []);
        $health['issue'] = $issue;
        $health['checked_at'] ??= now()->toIso8601String();
        $health['checks'] = array_map(
            static fn ($c) => ($c['key'] ?? null) === 'token' ? ['key' => 'token', 'status' => 'fail'] : $c,
            (array) ($health['checks'] ?? ChannelHealth::defaultChecks($channel)),
        );

        $this->apply($channel, [
            'status' => ChannelStatus::NeedsReauth,
            'health' => $health,
            'last_error' => $error !== null ? mb_substr($error, 0, 500) : $channel->last_error,
            'last_error_at' => now(),
            ...($wipeToken ? ['access_token' => null] : []),
        ]);
        Log::info('channels.needs_reauth', ['channel_id' => $channel->id, 'issue' => $issue]);
    }

    public function recordError(Channel $channel, string $error): void
    {
        $channel->forceFill(['last_error' => mb_substr($error, 0, 500), 'last_error_at' => now()])->saveQuietly();
    }

    /**
     * Writes a fresh health result (and optionally a new status); broadcasts when status or health state changed.
     *
     * @param  array<string, mixed>  $health
     * @param  array<string, mixed>  $extra
     */
    public function recordHealth(Channel $channel, array $health, ?ChannelStatus $status = null, array $extra = []): void
    {
        $this->apply($channel, ['health' => $health, ...($status ? ['status' => $status] : []), ...$extra]);
    }

    /**
     * @param  array<string, mixed>  $patch
     */
    public function apply(Channel $channel, array $patch): void
    {
        $beforeStatus = $channel->status->value;
        $beforeState = ChannelHealth::summary($channel)['state'];
        $channel->forceFill($patch)->save();
        $changed = $beforeStatus !== $channel->status->value || $beforeState !== ChannelHealth::summary($channel)['state'];
        if ($changed) {
            Realtime::dispatch(new ChannelStatusChanged($channel, $beforeStatus));
        }
    }
}
