<?php

declare(strict_types=1);

namespace App\Actions\TikTok;

use App\Enums\AiMode;
use App\Enums\ChannelType;
use App\Enums\ConversationStatus;
use App\Enums\DeliveryStatus;
use App\Enums\MessageDirection;
use App\Enums\SenderType;
use App\Models\Channel;
use App\Models\Contact;
use App\Models\ContactIdentity;
use App\Models\Conversation;
use App\Models\Message;
use App\Services\TikTok\ContractBridge;
use App\Services\TikTok\InboxEvents;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Persists one Business Messaging webhook message (im_receive_msg = from the customer, im_send_msg = echo of a
 * message the business sent from any client). Only called when DMs are enabled for the workspace.
 *
 * Primary path: CHANNELS' App\Actions\Channels\RecordInboundMessage (contact + identity upsert, conversation,
 * idempotent message, Inbox events, AI trigger). Fallback (that action not available yet): the same steps here.
 *
 * The TikTok `conversation_id` (needed to reply) is kept on the contact identity: profile.tiktok_conversation_id.
 * The customer id is the TikTok `unique_identifier` (same id as on comments, so commenters and DM senders merge).
 */
final class IngestTikTokMessage
{
    /**
     * @param  array<string, mixed>  $content  The decoded `content` of the webhook
     */
    public function handle(Channel $channel, array $content, bool $echo = false): ?Message
    {
        $messageId = (string) ($content['message_id'] ?? '');
        $conversationId = (string) ($content['conversation_id'] ?? '');
        if ($messageId === '' || $conversationId === '') {
            return null;
        }

        $customer = $echo ? ($content['to_user'] ?? []) : ($content['from_user'] ?? []);
        $customerId = (string) (($customer['id'] ?? null) ?: ($content['unique_identifier'] ?? ''));
        if ($customerId === '' || $customerId === $channel->external_id) {
            return null;
        }
        $username = (string) ($echo ? ($content['to'] ?? '') : ($content['from'] ?? ''));
        $at = IngestTikTokComment::time($content['timestamp'] ?? null);
        $body = self::content($content);
        $text = $body['text'] ?? null;
        $replyTo = $content['referenced_message_info']['referenced_message_id'] ?? null;

        if (Message::query()->where('channel_id', $channel->id)->where('external_id', $messageId)->exists()) {
            return Message::query()->where('channel_id', $channel->id)->where('external_id', $messageId)->first();
        }

        $recorded = ! config('services.tiktok.use_channels_recorder') ? null : ContractBridge::call('App\\Actions\\Channels\\RecordInboundMessage', $channel, [
            'channel' => ChannelType::Tiktok->value,
            'externalUserId' => $customerId,
            'externalMessageId' => $messageId,
            'externalThreadId' => $conversationId,
            'direction' => $echo ? MessageDirection::Outbound->value : MessageDirection::Inbound->value,
            'origin' => $echo ? 'tiktok_app' : null,
            'appId' => null,
            'content' => $body,
            'text' => $text,
            'media' => [],
            'replyToExternalId' => is_scalar($replyTo) ? (string) $replyTo : null,
            'profileName' => $username !== '' ? $username : null,
            'username' => $username !== '' ? $username : null,
            'referral' => null,
            'standby' => false,
            'historical' => false,
            'story' => null,
            'sentAt' => $at,
            'occurredAt' => $at,
        ]);

        if ($recorded instanceof Message) {
            $this->rememberConversation($channel, $customerId, $conversationId, $username);

            return $recorded;
        }

        return $this->record($channel, $customerId, $username, $conversationId, $messageId, $body, $text, $at, $echo);
    }

    /**
     * @param  array<string, mixed>  $body
     */
    private function record(Channel $channel, string $customerId, string $username, string $conversationId, string $messageId, array $body, ?string $text, CarbonImmutable $at, bool $echo): Message
    {
        $created = false;
        $conversationCreated = false;

        $message = DB::transaction(function () use ($channel, $customerId, $username, $conversationId, $messageId, $body, $text, $at, $echo, &$created, &$conversationCreated): Message {
            $identity = ContactIdentity::query()->where('channel_id', $channel->id)->where('external_user_id', $customerId)->lockForUpdate()->first();
            if ($identity === null) {
                $contact = Contact::query()->create(['display_name' => $username !== '' ? '@'.ltrim($username, '@') : __('tiktok.unknown_user')]);
                $identity = ContactIdentity::query()->create([
                    'contact_id' => $contact->id,
                    'channel_id' => $channel->id,
                    'channel_type' => ChannelType::Tiktok,
                    'external_user_id' => $customerId,
                    'username' => $username !== '' ? ltrim($username, '@') : null,
                    'profile' => ['tiktok_conversation_id' => $conversationId],
                ]);
            }
            $identity->forceFill([
                'profile' => ['tiktok_conversation_id' => $conversationId] + (array) $identity->profile,
                'last_inbound_at' => $echo ? $identity->last_inbound_at : $at,
            ])->save();

            $conversation = Conversation::query()
                ->where('contact_identity_id', $identity->id)
                ->where('status', '!=', ConversationStatus::Closed)
                ->lockForUpdate()
                ->first();
            if ($conversation === null) {
                $conversation = Conversation::query()->create([
                    'contact_id' => $identity->contact_id,
                    'contact_identity_id' => $identity->id,
                    'channel_id' => $channel->id,
                    'channel_type' => ChannelType::Tiktok,
                    'status' => ConversationStatus::Open,
                    'ai_mode' => $channel->ai_enabled ? AiMode::Ai : AiMode::Human,
                ]);
                $conversationCreated = true;
            }

            $message = Message::query()->firstOrCreate(
                ['channel_id' => $channel->id, 'external_id' => $messageId],
                [
                    'conversation_id' => $conversation->id,
                    'direction' => $echo ? MessageDirection::Outbound : MessageDirection::Inbound,
                    'sender_type' => $echo ? SenderType::Agent : SenderType::Customer,
                    'origin' => $echo ? 'tiktok_app' : null,
                    'content' => $body,
                    'text' => $text,
                    'delivery_status' => $echo ? DeliveryStatus::Sent : DeliveryStatus::Delivered,
                    'sent_at' => $at,
                ],
            );
            $created = $message->wasRecentlyCreated;

            if ($created) {
                $preview = $text !== null && $text !== '' ? Str::limit((string) preg_replace('/\s+/', ' ', $text), 140) : '['.($body['type'] ?? 'message').']';
                $conversation->forceFill([
                    'last_message_at' => $at,
                    'last_message_preview' => $preview,
                    'last_message_direction' => $echo ? MessageDirection::Outbound : MessageDirection::Inbound,
                    'last_customer_message_at' => $echo ? $conversation->last_customer_message_at : $at,
                    'unread_count' => $echo ? $conversation->unread_count : $conversation->unread_count + 1,
                ])->save();
                $channel->forceFill(['last_event_at' => now()])->save();

                if ($conversationCreated) {
                    InboxEvents::fire('ConversationCreated', $conversation);
                }
                InboxEvents::fire('MessageCreated', $message);
                InboxEvents::fire('ConversationUpdated', $conversation);
            }

            return $message;
        });

        if ($created && ! $echo) {
            $conversation = $message->conversation;
            $job = 'App\\Jobs\\Ai\\GenerateAiReply';
            if ($conversation && $conversation->ai_mode === AiMode::Ai && $channel->ai_enabled && class_exists($job)) {
                dispatch(new $job((string) $conversation->id, (string) $message->id));
            }
        }

        return $message;
    }

    private function rememberConversation(Channel $channel, string $customerId, string $conversationId, string $username): void
    {
        $identity = ContactIdentity::query()->where('channel_id', $channel->id)->where('external_user_id', $customerId)->first();
        if ($identity !== null) {
            $identity->forceFill([
                'profile' => ['tiktok_conversation_id' => $conversationId] + (array) $identity->profile,
                'username' => $identity->username ?? ($username !== '' ? ltrim($username, '@') : null),
            ])->save();
        }
    }

    /**
     * Maps the TikTok message to the channel-agnostic `messages.content` shape.
     *
     * @param  array<string, mixed>  $c
     * @return array<string, mixed>
     */
    public static function content(array $c): array
    {
        $type = (string) ($c['type'] ?? 'text');

        return match ($type) {
            'text' => ['type' => 'text', 'text' => (string) ($c['text']['body'] ?? '')],
            'share_post' => ['type' => 'text', 'text' => trim((string) ($c['share_post']['embed_url'] ?? '')) ?: '[TikTok post]'],
            'image' => ['type' => 'unsupported', 'provider_type' => 'image', 'text' => '[image]', 'media_id' => $c['image']['media_id'] ?? null],
            'sticker', 'emoji' => ['type' => 'unsupported', 'provider_type' => $type, 'text' => '['.$type.']'],
            'template' => ['type' => 'text', 'text' => (string) ($c['template']['elements'][0]['title'] ?? '[card]')],
            default => ['type' => 'unsupported', 'provider_type' => $type, 'text' => '['.$type.']'],
        };
    }
}
