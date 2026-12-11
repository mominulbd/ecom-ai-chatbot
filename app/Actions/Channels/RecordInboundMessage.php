<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Actions\Inbox\BroadcastConversation;
use App\Actions\Inbox\Realtime;
use App\Actions\Inbox\RecordSystemEvent;
use App\Enums\AiMode;
use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Enums\ConversationStatus;
use App\Enums\DeliveryStatus;
use App\Enums\MediaKind;
use App\Enums\MediaStatus;
use App\Enums\MessageDirection;
use App\Enums\SenderType;
use App\Events\Channels\OrderConfirmationPostback;
use App\Events\Inbox\ConversationCreated;
use App\Events\Inbox\MessageCreated;
use App\Events\Inbox\MessageUpdated;
use App\Jobs\Channels\DownloadInboundMedia;
use App\Models\AiSetting;
use App\Models\Channel;
use App\Models\Contact;
use App\Models\ContactIdentity;
use App\Models\Conversation;
use App\Models\MediaAsset;
use App\Models\Message;
use App\Services\Channels\Data\InboundMessageData;
use App\Services\Channels\MediaStore;
use App\Services\Meta\Adapters\BaseAdapter;
use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\MetaChannels;
use App\Support\Phone;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Stores one inbound (or echoed) message idempotently and runs its side effects (legacy processors/inbound.ts
 * + domain/inbound-plan.ts). Runs inside the channel's workspace context.
 *
 * - Own-app echo: reconcile the stored outbound message (no new row).
 * - Duplicate delivery (same external id): no side effects.
 * - Echo from Page Inbox / WA Business App / another app: stored as an agent message with its `origin`, and the
 *   AI is paused (ai_mode human, reason `echo`) with an `ai_paused_echo` system line.
 * - Customer message: unread +1, `last_customer_message_at` (24 h window) when newer, reopen a pending thread,
 *   AI reply (App\Jobs\Ai\GenerateAiReply) when the thread, channel, workspace and AI settings allow it.
 *   Standby / Coexistence history: stored only, never automated.
 * - Media: pending media_assets linked into content.attachments, downloaded by DownloadInboundMedia ('media');
 *   a text-less voice note holds the AI until App\Jobs\Ai\TranscribeVoiceNote finishes.
 * - `ORDER_CONFIRM:{orderId}` postbacks fire App\Events\Channels\OrderConfirmationPostback (COMMERCE confirms)
 *   instead of an AI turn.
 *
 * Returns null only for an own-app echo that matches nothing, or when the channel is disconnected.
 */
final class RecordInboundMessage
{
    /** AI debounce so bursts of messages get one answer. */
    public const int AI_DELAY_SECONDS = 3;

    public function __construct(private readonly MetaChannels $meta, private readonly RecordSystemEvent $systemEvents) {}

    public function handle(Channel $channel, InboundMessageData $d): ?Message
    {
        if ($d->isOwnEcho()) {
            return $this->reconcileOwnEcho($channel, $d);
        }
        if ($channel->disconnected_at !== null) {
            return null;
        }

        $profile = $this->prefetchProfile($channel, $d);
        $after = [];

        $message = DB::transaction(function () use ($channel, $d, $profile, &$after): ?Message {
            DB::select('select pg_advisory_xact_lock(hashtextextended(?, 0))', ['thread:'.$channel->id.':'.$d->externalUserId]);

            if (Message::query()->where('channel_id', $channel->id)->where('external_id', $d->externalMessageId)->exists()) {
                return null; // duplicate delivery
            }

            [$identity, $identityIsNew] = $this->upsertIdentity($channel, $d, $profile);
            [$conversation, $isNew] = $this->findOrCreateConversation($channel, $identity);

            $content = $d->content;
            $text = MessagePreview::text($content);
            $message = Message::query()->create([
                'conversation_id' => $conversation->id,
                'channel_id' => $channel->id,
                'direction' => $d->inbound ? MessageDirection::Inbound : MessageDirection::Outbound,
                'sender_type' => $d->inbound ? SenderType::Customer : SenderType::Agent,
                'origin' => $d->inbound ? null : ($d->origin ?? 'page_inbox'),
                'content' => $content,
                'text' => $text,
                'external_id' => $d->externalMessageId,
                'delivery_status' => $d->inbound ? DeliveryStatus::Delivered : DeliveryStatus::Sent,
                'reply_to_message_id' => $d->replyToExternalId
                    ? Message::query()->where('channel_id', $channel->id)->where('external_id', $d->replyToExternalId)->value('id')
                    : null,
                'sent_at' => $d->occurredAt,
            ]);

            // Media: pending assets, downloaded on the 'media' queue.
            $settings = AiSetting::query()->first();
            $voiceEnabled = (bool) ($settings->voice_notes_enabled ?? false);
            $hasAudio = false;
            if ($d->media !== []) {
                $attachments = (array) ($content['attachments'] ?? []);
                foreach ($d->media as $ref) {
                    if ($ref->url === null && $ref->providerMediaId === null) {
                        continue;
                    }
                    $kind = MediaKind::tryFrom($ref->kind === 'sticker' ? 'image' : $ref->kind) ?? MediaKind::File;
                    $hasAudio = $hasAudio || $kind === MediaKind::Audio;
                    $disk = MediaStore::disk();
                    $asset = MediaAsset::query()->create([
                        'kind' => $kind,
                        'purpose' => 'message_attachment',
                        'disk' => $disk,
                        'bucket' => MediaStore::bucket($disk),
                        'storage_key' => 'inbound/'.$channel->id.'/'.$message->id.'/'.$ref->index,
                        'file_name' => $ref->fileName,
                        'mime_type' => $ref->mimeType ?? 'application/octet-stream',
                        'source_url' => $ref->url,
                        'status' => MediaStatus::Pending,
                    ]);
                    if (isset($attachments[$ref->index])) {
                        $attachments[$ref->index]['media_asset_id'] = (string) $asset->id;
                    }
                    $transcribe = $kind === MediaKind::Audio && $d->inbound && $voiceEnabled;
                    $after[] = fn () => DownloadInboundMedia::dispatch((string) $asset->id, (string) $message->id, $ref->providerMediaId, $transcribe);
                }
                if (isset($content['attachments'])) {
                    $content['attachments'] = $attachments;
                    $message->forceFill(['content' => $content])->save();
                }
            }

            // Plan (legacy planInboundMessage).
            $last = $conversation->last_customer_message_at;
            $newer = $last === null || $d->occurredAt->greaterThan($last);
            $orderId = null;
            $patch = [];
            $isLatest = $conversation->last_message_at === null || $d->occurredAt->greaterThanOrEqualTo($conversation->last_message_at);
            if ($isLatest) {
                $patch += [
                    'last_message_at' => $d->occurredAt,
                    'last_message_preview' => MessagePreview::preview($content),
                    'last_message_direction' => $message->direction,
                ];
            }

            $pauseAi = false;
            $aiReply = false;
            if ($d->isEcho()) {
                $pauseAi = $conversation->ai_mode === AiMode::Ai;
                if ($pauseAi) {
                    $patch += ['ai_mode' => AiMode::Human, 'ai_paused_reason' => 'echo'];
                }
            } else {
                if ($newer) {
                    $patch['last_customer_message_at'] = $d->occurredAt;
                }
                if (! $d->suppressAutomation()) {
                    $conversation->unread_count = (int) $conversation->unread_count + 1;
                    $patch['unread_count'] = $conversation->unread_count;
                    if ($conversation->status === ConversationStatus::Pending) {
                        $patch['status'] = ConversationStatus::Open;
                    }
                    $parsed = BaseAdapter::parseOrderPayload($d->postbackPayload());
                    if ($parsed !== null && $parsed['action'] === 'confirm') {
                        $orderId = $parsed['order_id'];
                    }
                    $aiAllowed = $conversation->ai_mode === AiMode::Ai
                        && CurrentWorkspace::get()->isActive()
                        && ($settings->enabled ?? false)
                        && (bool) ($settings->channels[$channel->type->value] ?? true)
                        && $channel->ai_enabled
                        && $channel->status === ChannelStatus::Active;
                    $waitForTranscript = $hasAudio && $voiceEnabled && $text === null;
                    $aiReply = $aiAllowed && $orderId === null && ! $waitForTranscript;
                }
                $identity->forceFill(['last_inbound_at' => $d->occurredAt])->save();
            }

            if ($patch !== []) {
                $conversation->forceFill($patch)->save();
            }

            Realtime::dispatch(new MessageCreated($message));
            if ($pauseAi) {
                $this->systemEvents->handle($conversation, 'ai_paused_echo', ['origin' => (string) ($d->origin ?? 'page_inbox')]);
            }
            if ($isNew) {
                Realtime::dispatch(new ConversationCreated($conversation->fresh() ?? $conversation));
            } else {
                $after[] = fn () => BroadcastConversation::updated($conversation);
            }

            if ($orderId !== null) {
                $contactId = (string) $identity->contact_id;
                $conversationId = (string) $conversation->id;
                $workspaceId = (string) $channel->workspace_id;
                $after[] = fn () => OrderConfirmationPostback::dispatch($orderId, $contactId, $workspaceId, $conversationId);
            }
            if ($aiReply && class_exists('App\\Jobs\\Ai\\GenerateAiReply')) {
                $job = 'App\\Jobs\\Ai\\GenerateAiReply';
                $conversationId = (string) $conversation->id;
                $messageId = (string) $message->id;
                $after[] = fn () => dispatch(new $job($conversationId, $messageId))->delay(now()->addSeconds(self::AI_DELAY_SECONDS));
            }

            return $message;
        });

        if ($message !== null) {
            $this->touchChannel($channel, $d);
            foreach ($after as $fn) {
                try {
                    $fn();
                } catch (Throwable $e) {
                    report($e);
                }
            }
        }

        return $message;
    }

    /** Our own send echoed back: set the external id / status on the stored message if it is still missing. */
    private function reconcileOwnEcho(Channel $channel, InboundMessageData $d): ?Message
    {
        $m = Message::query()->where('channel_id', $channel->id)->where('external_id', $d->externalMessageId)->first();
        if ($m === null) {
            return null;
        }
        if (in_array($m->delivery_status, [DeliveryStatus::Pending, DeliveryStatus::Queued, DeliveryStatus::Unknown], true)) {
            $m->forceFill(['delivery_status' => DeliveryStatus::Sent, 'error_code' => null, 'error_message' => null])->save();
            Realtime::dispatch(new MessageUpdated($m));
        }

        return $m;
    }

    /**
     * @return array{name: ?string, username: ?string, picture_url: ?string, extra: array<string, mixed>}|null
     */
    private function prefetchProfile(Channel $channel, InboundMessageData $d): ?array
    {
        if (! $d->inbound || $channel->type === ChannelType::Whatsapp) {
            return null;
        }
        if (ContactIdentity::query()->where('channel_id', $channel->id)->where('external_user_id', $d->externalUserId)->exists()) {
            return null;
        }
        try {
            return $this->meta->adapter($channel->type)->fetchProfile(ChannelCredentials::fromChannel($channel), $d->externalUserId);
        } catch (Throwable) {
            return null; // profile is best effort (Meta denies it for some users)
        }
    }

    /**
     * @param  array{name: ?string, username: ?string, picture_url: ?string, extra: array<string, mixed>}|null  $profile
     * @return array{0: ContactIdentity, 1: bool}
     */
    private function upsertIdentity(Channel $channel, InboundMessageData $d, ?array $profile): array
    {
        $identity = ContactIdentity::query()->where('channel_id', $channel->id)->where('external_user_id', $d->externalUserId)->first();
        $name = $d->profileName ?? $profile['name'] ?? null;

        if ($identity !== null) {
            if ($d->profileName && ($identity->profile['name'] ?? null) !== $d->profileName) {
                $identity->forceFill(['profile' => [...(array) $identity->profile, 'name' => $d->profileName]])->save();
            }

            return [$identity, false];
        }

        $phone = $channel->type === ChannelType::Whatsapp ? Phone::normalizeBd('+'.ltrim($d->externalUserId, '+')) : null;
        $contact = $phone !== null ? Contact::query()->where('phone', $phone)->oldest()->first() : null;
        $contact ??= Contact::query()->create([
            'display_name' => $name ?? self::fallbackName($channel->type, $d->externalUserId),
            'avatar_url' => $profile['picture_url'] ?? null,
            'phone' => $phone,
            'last_seen_at' => $d->inbound ? $d->occurredAt : null,
        ]);

        $identity = ContactIdentity::query()->create([
            'contact_id' => $contact->id,
            'channel_id' => $channel->id,
            'channel_type' => $channel->type->value,
            'external_user_id' => $d->externalUserId,
            'username' => $d->username ?? $profile['username'] ?? null,
            'profile' => array_filter(['name' => $name, 'picture_url' => $profile['picture_url'] ?? null, ...($profile['extra'] ?? [])], static fn ($v) => $v !== null),
        ]);

        return [$identity, true];
    }

    /**
     * @return array{0: Conversation, 1: bool}
     */
    private function findOrCreateConversation(Channel $channel, ContactIdentity $identity): array
    {
        $c = Conversation::query()->where('contact_identity_id', $identity->id)->where('status', '!=', ConversationStatus::Closed->value)->first();
        if ($c !== null) {
            return [$c, false];
        }

        return [Conversation::query()->create([
            'contact_id' => $identity->contact_id,
            'contact_identity_id' => $identity->id,
            'channel_id' => $channel->id,
            'channel_type' => $channel->type->value,
            'status' => ConversationStatus::Open,
            'ai_mode' => AiMode::Ai,
            'unread_count' => 0,
        ]), true];
    }

    private function touchChannel(Channel $channel, InboundMessageData $d): void
    {
        if ($channel->last_event_at === null || $channel->last_event_at->lt(now()->subMinute())) {
            $channel->forceFill(['last_event_at' => now()])->saveQuietly();
        }
    }

    public static function fallbackName(ChannelType $type, string $externalUserId): string
    {
        $label = match ($type) {
            ChannelType::Messenger, ChannelType::FbComments => 'Messenger',
            ChannelType::Instagram => 'Instagram',
            ChannelType::Whatsapp => 'WhatsApp',
            default => ucfirst($type->value),
        };

        return $label.' '.substr($externalUserId, -4);
    }
}
