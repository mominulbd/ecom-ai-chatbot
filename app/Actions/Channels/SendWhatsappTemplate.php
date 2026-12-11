<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Actions\Inbox\BroadcastConversation;
use App\Actions\Inbox\Realtime;
use App\Enums\AiMode;
use App\Enums\ChannelType;
use App\Enums\DeliveryStatus;
use App\Enums\MessageDirection;
use App\Enums\SenderType;
use App\Enums\WaTemplateStatus;
use App\Events\Inbox\MessageCreated;
use App\Exceptions\DomainException;
use App\Jobs\Channels\SendOutboundMessage;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use App\Models\WhatsappTemplate;
use App\Services\Meta\WhatsappTemplates;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Sends an approved WhatsApp template into a conversation (allowed outside the 24 h window). Used by the inbox
 * "Send template" action. Persists the message (queued, content type `template`) and dispatches
 * SendOutboundMessage. Idempotent by `client_message_id`.
 */
final class SendWhatsappTemplate
{
    /**
     * @param  array{header?: list<string>, body?: list<string>, buttons?: list<array{index: int, value: string}>}  $parameters
     */
    public function handle(Conversation $conversation, User $actor, WhatsappTemplate $template, array $parameters = [], ?string $clientMessageId = null): Message
    {
        $key = $clientMessageId ? 'template:'.$clientMessageId : null;
        if ($key && ($existing = Message::query()->where('idempotency_key', $key)->first())) {
            return $existing;
        }
        if ($conversation->channel_type !== ChannelType::Whatsapp || $template->channel_id !== $conversation->channel_id) {
            throw DomainException::make('TEMPLATE_CHANNEL_MISMATCH', __('channels.templates.errors.channel_mismatch'), 422);
        }
        if ($template->status !== WaTemplateStatus::Approved) {
            throw DomainException::make('TEMPLATE_NOT_APPROVED', __('channels.templates.errors.not_approved'), 422);
        }
        $components = (array) $template->components;
        if (! empty($components['unsupported'])) {
            throw DomainException::make('TEMPLATE_UNSUPPORTED', __('channels.templates.errors.unsupported'), 422);
        }
        $issues = WhatsappTemplates::checkParameters($components, $parameters);
        if ($issues !== []) {
            throw DomainException::make('VALIDATION_FAILED', __('channels.templates.errors.parameters'), 422, array_map(static fn ($c) => [$c], $issues));
        }

        $text = WhatsappTemplates::renderText($components, $parameters);
        $message = DB::transaction(function () use ($conversation, $actor, $template, $parameters, $components, $text, $key, $clientMessageId): Message {
            $m = Message::query()->create([
                'conversation_id' => $conversation->id,
                'channel_id' => $conversation->channel_id,
                'direction' => MessageDirection::Outbound,
                'sender_type' => SenderType::Agent,
                'sender_user_id' => $actor->id,
                'origin' => 'app',
                'content' => [
                    'type' => 'template',
                    'template_id' => (string) $template->id,
                    'name' => $template->name,
                    'language' => $template->language,
                    'category' => $template->category->value,
                    'text' => $text,
                    'components' => $components,
                    'parameters' => $parameters,
                    'header_media_asset_id' => $components['header']['example_media_id'] ?? null,
                ],
                'text' => $text,
                'delivery_status' => DeliveryStatus::Queued,
                'client_message_id' => $clientMessageId,
                'idempotency_key' => $key,
                'sent_at' => now(),
            ]);
            $conversation->forceFill([
                'last_message_at' => $m->sent_at,
                'last_message_preview' => Str::limit((string) preg_replace('/\s+/', ' ', $text), 140),
                'last_message_direction' => MessageDirection::Outbound,
                'ai_mode' => AiMode::Human,
                'ai_paused_reason' => $conversation->ai_mode === AiMode::Ai ? 'takeover' : $conversation->ai_paused_reason,
                'assignee_user_id' => $conversation->assignee_user_id ?? $actor->id,
            ])->save();
            Realtime::dispatch(new MessageCreated($m));
            BroadcastConversation::updated($conversation);

            return $m;
        });

        SendOutboundMessage::dispatch((string) $message->id);

        return $message;
    }
}
