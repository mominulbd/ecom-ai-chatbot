<?php

declare(strict_types=1);

namespace App\Jobs\Channels;

use App\Actions\Channels\ChannelStatusUpdater;
use App\Actions\Inbox\Realtime;
use App\Enums\AiMode;
use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Enums\DeliveryStatus;
use App\Enums\SenderType;
use App\Events\Inbox\MessageUpdated;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\Channel;
use App\Models\ContactIdentity;
use App\Models\Conversation;
use App\Models\MediaAsset;
use App\Models\Message;
use App\Services\Channels\MediaStore;
use App\Services\Channels\SendRateLimiter;
use App\Services\Channels\WindowPolicy;
use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\Data\SendOptions;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use App\Services\Meta\MetaChannels;
use App\Services\TikTok\TikTokAdapter;
use App\Services\TikTok\TikTokDmWindow;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

/**
 * Delivers one persisted outbound message (queue 'outbound'; legacy processors/outbound.ts).
 *
 *   queued --claim--> unknown (in flight) --> sent | failed
 *                                        \--> unknown (timeout: never re-sent blindly; echoes/statuses reconcile)
 *                                        \--> queued (rate limited / transient: released and retried)
 *
 * Policy right before the send: channel usable, AI paused after a takeover (AI_PAUSED), 24 h window
 * (CHANNEL_WINDOW_CLOSED; WhatsApp templates exempt; HUMAN_AGENT tag per App\Services\Channels\WindowPolicy),
 * per-channel token bucket. Auth errors fail the message and flag the channel needs_reauth.
 */
class SendOutboundMessage implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    /** Rate-limit re-delays allowed before a message is failed. */
    public const int MAX_SEND_ATTEMPTS = 25;

    public int $tries = 30;

    public int $maxExceptions = 4;

    /** @var list<int> */
    public array $backoff = [5, 30, 120];

    public function __construct(public string $messageId)
    {
        $this->workspaceId = (string) (CurrentWorkspace::id()
            ?? CurrentWorkspace::bypass(fn () => Message::query()->whereKey($messageId)->value('workspace_id')));
        $this->onQueue('outbound');
    }

    public function handle(MetaChannels $meta, SendRateLimiter $limiter, ChannelStatusUpdater $channels): void
    {
        $m = Message::query()->find($this->messageId);
        if ($m === null || $m->delivery_status !== DeliveryStatus::Queued) {
            return;
        }
        $conv = Conversation::query()->find($m->conversation_id);
        $identity = $conv ? ContactIdentity::query()->find($conv->contact_identity_id) : null;
        $channel = Channel::query()->find($m->channel_id);

        if ($conv === null || $identity === null) {
            $this->fail_($m, 'CHANNEL_API_ERROR', 'contact identity missing');

            return;
        }
        if ($channel === null || $channel->disconnected_at !== null || $channel->status === ChannelStatus::Disconnected) {
            $this->fail_($m, 'CHANNEL_DISCONNECTED', 'channel disconnected');

            return;
        }
        if ($channel->status === ChannelStatus::NeedsReauth) {
            $this->fail_($m, 'CHANNEL_NEEDS_REAUTH', 'channel needs re-authorization');

            return;
        }
        $handoffNotice = $conv->ai_paused_reason === 'handoff' && $conv->handoff_at !== null && $m->created_at->lte($conv->handoff_at->copy()->addSeconds(5));
        if ($m->sender_type === SenderType::Ai && $conv->ai_mode !== AiMode::Ai && ! $handoffNotice) {
            $this->fail_($m, 'AI_PAUSED', 'AI paused before send');

            return;
        }

        $content = (array) $m->content;
        $decision = $channel->type === ChannelType::Tiktok
            ? ['allowed' => true, 'tag' => false, 'reason' => null] // TikTok window rules below
            : WindowPolicy::evaluate($conv, $m->sender_type, ($content['type'] ?? null) === 'template', CurrentWorkspace::find());
        if (! $decision['allowed']) {
            $this->fail_($m, 'CHANNEL_WINDOW_CLOSED', $decision['reason']);

            return;
        }
        if ($channel->type === ChannelType::Tiktok) {
            // TikTok: user-started conversations only, plus per-window message caps.
            $tw = TikTokDmWindow::for($conv, null, (string) $m->id);
            if ($tw->blockedCode !== null) {
                $this->fail_($m, $tw->blockedCode === 'WINDOW_CLOSED' ? 'CHANNEL_WINDOW_CLOSED' : $tw->blockedCode, 'tiktok '.$tw->state);

                return;
            }
        }

        $wait = $limiter->acquire($channel->type->value, (string) $channel->id);
        if ($wait > 0) {
            if ($m->send_attempts >= self::MAX_SEND_ATTEMPTS) {
                $this->fail_($m, 'RATE_LIMITED', 'send budget exhausted');

                return;
            }
            $m->increment('send_attempts');
            $this->release($wait);

            return;
        }

        // Claim (compare-and-set queued -> unknown): losing the race means another worker owns the send.
        $claimed = Message::query()->whereKey($m->id)->where('delivery_status', DeliveryStatus::Queued->value)
            ->update(['delivery_status' => DeliveryStatus::Unknown->value, 'send_attempts' => $m->send_attempts + 1, 'updated_at' => now()]);
        if ($claimed === 0) {
            return;
        }

        try {
            $replyTo = $m->reply_to_message_id ? Message::query()->whereKey($m->reply_to_message_id)->value('external_id') : null;
            $locale = (string) (CurrentWorkspace::find()->default_locale ?? 'bn');
            $adapter = $meta->adapter($channel->type);
            $result = $adapter instanceof TikTokAdapter
                ? $adapter->sendTextFor($channel, self::tiktokConversationId($identity), TikTokAdapter::textOf($content), $replyTo)
                : $adapter->sendContent(
                    ChannelCredentials::fromChannel($channel),
                    $identity->external_user_id,
                    $this->withMediaUrls($content),
                    new SendOptions(humanAgentTag: $decision['tag'], replyToExternalId: $replyTo, locale: $locale === 'en' ? 'en' : 'bn'),
                );
        } catch (MetaApiException $e) {
            $this->onMetaError($m, $channel, $e, $channels);

            return;
        } catch (Throwable $e) {
            if ($this->attempts() >= 3) {
                $this->fail_($m->refresh(), 'CHANNEL_API_ERROR', $e->getMessage());

                return;
            }
            $this->requeue($m);

            throw $e;
        }

        $m->refresh()->forceFill([
            'delivery_status' => DeliveryStatus::Sent,
            'external_id' => $result->firstId() ?? $m->external_id,
            'error_code' => null,
            'error_message' => null,
            'ai_meta' => count($result->externalMessageIds) > 1
                ? [...(array) $m->ai_meta, 'external_ids' => $result->externalMessageIds]
                : $m->ai_meta,
        ])->save();
        Realtime::dispatch(new MessageUpdated($m));
    }

    /** TikTok replies address the TikTok conversation_id kept on the identity by the TikTok ingest. */
    private static function tiktokConversationId(ContactIdentity $identity): string
    {
        $profile = (array) $identity->profile;

        return (string) ($profile['tiktok_conversation_id'] ?? $profile['conversation_id'] ?? $identity->external_user_id);
    }

    private function onMetaError(Message $m, Channel $channel, MetaApiException $e, ChannelStatusUpdater $channels): void
    {
        $m->refresh();
        switch ($e->kind) {
            case MetaErrorKind::TokenInvalid:
            case MetaErrorKind::Permission:
                $this->fail_($m, 'CHANNEL_NEEDS_REAUTH', $e->getMessage());
                $channels->needsReauth($channel, 'token_invalid', $e->shortCode().' '.$e->getMessage());
                break;
            case MetaErrorKind::RateLimited:
                $this->requeue($m);
                $this->release(max(5, (int) ($e->retryAfterSeconds ?? 60)));
                break;
            case MetaErrorKind::Temporary:
                if ($this->attempts() >= 3) {
                    $this->fail_($m, 'CHANNEL_API_ERROR', $e->getMessage());
                } else {
                    $this->requeue($m);
                    $this->release($this->backoff[$this->attempts() - 1] ?? 60);
                }
                break;
            case MetaErrorKind::Timeout:
                // Unknown outcome: keep `unknown`, surface it, let echoes / status webhooks reconcile.
                $m->forceFill(['error_code' => $e->shortCode(), 'error_message' => mb_substr($e->getMessage(), 0, 500)])->save();
                Realtime::dispatch(new MessageUpdated($m));
                break;
            case MetaErrorKind::WindowClosed:
                $this->fail_($m, 'CHANNEL_WINDOW_CLOSED', $e->getMessage());
                break;
            default:
                $this->fail_($m, $e->errorCode(), $e->shortCode().' '.$e->getMessage());
        }
    }

    /**
     * Signed URLs for stored attachments / template header media so Meta can fetch them.
     *
     * @param  array<string, mixed>  $content
     * @return array<string, mixed>
     */
    private function withMediaUrls(array $content): array
    {
        if (($content['type'] ?? null) === 'media') {
            foreach ((array) ($content['attachments'] ?? []) as $i => $a) {
                if (! empty($a['media_asset_id']) && ($asset = MediaAsset::query()->whereKey($a['media_asset_id'])->first())) {
                    $content['attachments'][$i]['url'] = MediaStore::url($asset);
                }
            }
        }
        if (($content['type'] ?? null) === 'template' && ! empty($content['header_media_asset_id'])
            && ($asset = MediaAsset::query()->whereKey($content['header_media_asset_id'])->first())) {
            $content['header_media_url'] = MediaStore::url($asset);
            $content['header_file_name'] = $asset->file_name;
        }

        return $content;
    }

    private function requeue(Message $m): void
    {
        Message::query()->whereKey($m->id)->where('delivery_status', DeliveryStatus::Unknown->value)
            ->update(['delivery_status' => DeliveryStatus::Queued->value]);
    }

    private function fail_(Message $m, string $code, ?string $reason): void
    {
        $m->forceFill([
            'delivery_status' => DeliveryStatus::Failed,
            'error_code' => $code,
            'error_message' => $reason !== null ? mb_substr($reason, 0, 500) : null,
        ])->save();
        Realtime::dispatch(new MessageUpdated($m));
    }

    public function failed(?Throwable $e): void
    {
        CurrentWorkspace::runAs($this->workspaceId, function () use ($e): void {
            $m = Message::query()->find($this->messageId);
            if ($m !== null && in_array($m->delivery_status, [DeliveryStatus::Queued, DeliveryStatus::Unknown], true) && $m->error_code === null) {
                $this->fail_($m, 'CHANNEL_API_ERROR', $e?->getMessage());
            }
        });
    }
}
