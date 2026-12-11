<?php

declare(strict_types=1);

namespace App\Services\Meta\Adapters;

use App\Services\Meta\Data\ChannelCredentials;
use App\Services\Meta\Data\SendOptions;
use App\Services\Meta\Data\SendResult;
use App\Services\Meta\Exceptions\MetaApiException;
use App\Services\Meta\Exceptions\MetaErrorKind;
use App\Services\Meta\GraphClient;
use App\Support\Money;

abstract class BaseAdapter implements ChannelAdapter
{
    /** Postback payload of product-card "Order" buttons. */
    public const string PRODUCT_PAYLOAD_PREFIX = 'PRODUCT:';

    /** Postback payloads of the order confirmation buttons (handled deterministically, never by the LLM). */
    public const string ORDER_CONFIRM_PREFIX = 'ORDER_CONFIRM:';

    public const string ORDER_CANCEL_PREFIX = 'ORDER_CANCEL:';

    public function __construct(protected readonly GraphClient $graph) {}

    public static function productPayload(string $productId, ?string $variantId): string
    {
        return self::PRODUCT_PAYLOAD_PREFIX.$productId.':'.($variantId ?? '');
    }

    /**
     * @return array{action: 'confirm'|'cancel', order_id: string}|null
     */
    public static function parseOrderPayload(?string $payload): ?array
    {
        if ($payload === null) {
            return null;
        }
        foreach (['confirm' => self::ORDER_CONFIRM_PREFIX, 'cancel' => self::ORDER_CANCEL_PREFIX] as $action => $prefix) {
            if (str_starts_with($payload, $prefix)) {
                $id = trim(substr($payload, strlen($prefix)));

                return preg_match('/^[0-9a-f-]{36}$/i', $id) ? ['action' => $action, 'order_id' => $id] : null;
            }
        }

        return null;
    }

    protected static function unsupported(string $op, string $type): never
    {
        throw MetaApiException::of(MetaErrorKind::Unsupported, "{$op} is not supported on {$type}");
    }

    protected static function invalid(string $message): never
    {
        throw MetaApiException::of(MetaErrorKind::InvalidRequest, $message);
    }

    protected static function mapsLink(float $lat, float $lng): string
    {
        return "https://maps.google.com/?q={$lat},{$lng}";
    }

    /**
     * @param  array<string, mixed>  $p  product card
     */
    protected static function productCaption(array $p, string $locale): string
    {
        $parts = [(string) ($p['title'] ?? ''), (string) ($p['subtitle'] ?? ''), Money::format((int) ($p['price_minor'] ?? 0), $locale)];

        return implode("\n", array_filter($parts, static fn ($x) => trim($x) !== ''));
    }

    public function sendText(ChannelCredentials $cred, string $to, string $text, ?SendOptions $opts = null): SendResult
    {
        self::unsupported('sendText', $this->type()->value);
    }

    public function sendContent(ChannelCredentials $cred, string $to, array $content, ?SendOptions $opts = null): SendResult
    {
        self::unsupported('sendContent', $this->type()->value);
    }

    public function markSeen(ChannelCredentials $cred, string $to, ?string $messageId = null): void
    {
        self::unsupported('markSeen', $this->type()->value);
    }

    public function typing(ChannelCredentials $cred, string $to, bool $on, ?string $messageId = null): void
    {
        self::unsupported('typing', $this->type()->value);
    }

    public function replyToComment(ChannelCredentials $cred, string $commentId, string $text): string
    {
        self::unsupported('replyToComment', $this->type()->value);
    }

    public function privateReply(ChannelCredentials $cred, string $commentId, string $text): SendResult
    {
        self::unsupported('privateReply', $this->type()->value);
    }

    public function hideComment(ChannelCredentials $cred, string $commentId, bool $hidden): void
    {
        self::unsupported('hideComment', $this->type()->value);
    }

    public function fetchProfile(ChannelCredentials $cred, string $userId): ?array
    {
        return null;
    }
}
