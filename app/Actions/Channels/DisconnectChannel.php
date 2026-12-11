<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Actions\Inbox\Realtime;
use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Events\Channels\ChannelStatusChanged;
use App\Models\Channel;
use App\Services\Meta\MetaOAuth;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Disconnects a channel: wipes the token, marks it disconnected (history stays), then best-effort webhook
 * cleanup on Meta (Page fields of the remaining sibling channel, IG unsubscribe, WABA unsubscribe when no other
 * live number of the WABA remains anywhere).
 */
final class DisconnectChannel
{
    public function __construct(private readonly MetaOAuth $oauth) {}

    public function handle(Channel $channel, ?string $reason = null): Channel
    {
        $token = $channel->access_token;
        $before = $channel->status->value;

        DB::transaction(function () use ($channel, $reason): void {
            $settings = (array) ($channel->settings ?? []);
            unset($settings['encrypted_pin']);
            $channel->forceFill([
                'status' => ChannelStatus::Disconnected,
                'disconnected_at' => now(),
                'access_token' => null,
                'refresh_token' => null,
                'webhook_subscribed' => false,
                'settings' => $settings,
            ])->save();
            Audit::record('channel.disconnected', $channel, ['type' => $channel->type->value, 'name' => $channel->name], $reason);
        });
        Realtime::dispatch(new ChannelStatusChanged($channel, $before));

        if (is_string($token) && $token !== '') {
            $this->cleanupRemote($channel, $token);
        }

        return $channel;
    }

    private function cleanupRemote(Channel $channel, string $token): void
    {
        try {
            $id = (string) $channel->external_id;
            switch ($channel->type) {
                case ChannelType::Messenger:
                case ChannelType::FbComments:
                    $live = fn (ChannelType $t) => Channel::query()->where('type', $t->value)->where('external_id', $id)->whereNull('disconnected_at')->exists();
                    $this->oauth->subscribePage($id, $token, MetaOAuth::pageWebhookFields($live(ChannelType::Messenger), $live(ChannelType::FbComments)));
                    break;
                case ChannelType::Instagram:
                    $this->oauth->unsubscribeInstagram($id, $token);
                    break;
                case ChannelType::Whatsapp:
                    $others = CurrentWorkspace::bypass(fn () => Channel::query()->where('type', 'whatsapp')
                        ->where('external_parent_id', $channel->external_parent_id)->whereNull('disconnected_at')->count());
                    if ($channel->external_parent_id && $others === 0) {
                        $this->oauth->unsubscribeWaba((string) $channel->external_parent_id, $token);
                    }
                    break;
                default:
                    break;
            }
        } catch (Throwable $e) {
            Log::warning('channels.disconnect.cleanup_failed', ['channel_id' => $channel->id, 'error' => $e::class]);
        }
    }
}
