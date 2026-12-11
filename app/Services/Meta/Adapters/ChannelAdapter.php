<?php

declare(strict_types=1);

namespace App\Services\Meta\Adapters;

use App\Enums\ChannelType;
use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\Data\SendOptions;
use App\Services\Meta\Data\SendResult;
use App\Services\Meta\Exceptions\MetaApiException;

/**
 * One adapter per channel type (legacy packages/channels adapters). Unsupported operations throw
 * MetaApiException(kind unsupported). All methods throw MetaApiException on API failures.
 *
 * `$content` is the channel-agnostic message content stored in messages.content (snake_case jsonb):
 *   text {text, quick_replies?: [{title, payload}]}
 *   media {text, attachments: [{kind, media_asset_id, url, mime_type, file_name, size_bytes, duration_sec, transcript?}]}
 *   products {text, products: [{product_id, variant_id, title, subtitle, price_minor, image_url, in_stock}]}
 *   order_confirmation {text, order_id, order_number, total_minor, confirmed}
 *   postback {title, payload} · location {latitude, longitude, label}
 *   template {name, language, text, template_id?, category?, components?, parameters?, header_media_asset_id?, header_media_url?}
 *   event {event, params?} (internal, never sent) · unsupported {provider_type, text}
 */
interface ChannelAdapter
{
    public function type(): ChannelType;

    public function sendText(ChannelCredentials $cred, string $to, string $text, ?SendOptions $opts = null): SendResult;

    /**
     * @param  array<string, mixed>  $content
     */
    public function sendContent(ChannelCredentials $cred, string $to, array $content, ?SendOptions $opts = null): SendResult;

    /** Marks the thread read (WhatsApp needs the inbound message id). */
    public function markSeen(ChannelCredentials $cred, string $to, ?string $messageId = null): void;

    public function typing(ChannelCredentials $cred, string $to, bool $on, ?string $messageId = null): void;

    /** @throws MetaApiException */
    public function replyToComment(ChannelCredentials $cred, string $commentId, string $text): string;

    /** @throws MetaApiException */
    public function privateReply(ChannelCredentials $cred, string $commentId, string $text): SendResult;

    /** @throws MetaApiException */
    public function hideComment(ChannelCredentials $cred, string $commentId, bool $hidden): void;

    /**
     * Customer profile (name, picture). Null when the channel has no profile API.
     *
     * @return array{name: ?string, username: ?string, picture_url: ?string, extra: array<string, mixed>}|null
     */
    public function fetchProfile(ChannelCredentials $cred, string $userId): ?array;
}
