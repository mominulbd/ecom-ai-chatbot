<?php

declare(strict_types=1);

namespace App\Http\Resources\Inbox;

use App\Models\Message;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A thread message. `content` is the channel-agnostic MessageContent union, discriminated by `content.type`:
 * text {text, quick_replies?} · media {text, attachments[{kind: image|audio|video|file|sticker, url, mime_type,
 * file_name, size_bytes, duration_sec, transcript?}]} · products {text, products[{product_id, variant_id, title,
 * subtitle, price_minor, image_url, in_stock}]} · order_confirmation {text, order_id, order_number, total_minor,
 * confirmed} · template {name, language, text} · event {event, params} (system line) · location · postback ·
 * unsupported.
 *
 * @mixin Message
 */
class MessageResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'conversation_id' => (string) $this->conversation_id,
            'direction' => $this->direction->value,
            'sender_type' => $this->sender_type->value,
            'sender' => $this->whenLoaded('sender', fn () => $this->sender ? UserRefResource::make($this->sender)->resolve() : null),
            'content' => $this->content ?? [],
            'text' => $this->text,
            'delivery_status' => $this->delivery_status->value,
            'error' => $this->error_code ? ['code' => $this->error_code, 'message' => (string) $this->error_message] : null,
            'ai_meta' => $this->ai_meta,
            'origin' => $this->origin,
            'client_message_id' => $this->client_message_id,
            'sent_at' => $this->sent_at->toIso8601String(),
            'delivered_at' => $this->delivered_at?->toIso8601String(),
            'read_at' => $this->read_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
