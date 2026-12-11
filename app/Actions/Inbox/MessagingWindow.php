<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Enums\ChannelType;
use App\Exceptions\DomainException;
use App\Models\Conversation;
use Carbon\CarbonInterface;

/**
 * Meta messaging-window policy for human (agent) sends (legacy window-policy.ts).
 *
 * - Messenger / Instagram: free-form only within 24 h of the customer's last message (HUMAN_AGENT is L2).
 * - WhatsApp: free-form only inside the 24 h window; outside it only an approved template.
 * - TikTok DMs: TikTok's own 48 h / message-count rules (App\Services\TikTok\TikTokDmWindow, TIKTOK domain).
 * - Comment private reply: exactly one, within 7 days of the comment (never for TikTok comments).
 */
final class MessagingWindow
{
    public const int HOURS = 24;

    public const int PRIVATE_REPLY_DAYS = 7;

    /** Optional TIKTOK-domain integration (guarded so the inbox works without it). */
    private const string TIKTOK_WINDOW = 'App\\Services\\TikTok\\TikTokDmWindow';

    /**
     * @return array{last_customer_message_at: ?string, expires_at: ?string, is_open: bool, required_action: ?string}
     */
    public static function for(Conversation $c): array
    {
        if ($c->channel_type === ChannelType::Tiktok && class_exists(self::TIKTOK_WINDOW)) {
            $w = (self::TIKTOK_WINDOW)::for($c);

            return [
                'last_customer_message_at' => $w->lastCustomerMessageAt?->toIso8601String(),
                'expires_at' => $w->windowEndsAt?->toIso8601String(),
                'is_open' => $w->canSend(),
                'required_action' => $w->canSend() ? null : 'wait_for_customer',
            ];
        }

        $last = $c->last_customer_message_at;
        $expires = $last?->copy()->addHours(self::HOURS);
        $open = $expires !== null && $expires->isFuture();

        return [
            'last_customer_message_at' => $last?->toIso8601String(),
            'expires_at' => $expires?->toIso8601String(),
            'is_open' => $open,
            'required_action' => $open ? null : ($c->channel_type === ChannelType::Whatsapp ? 'whatsapp_template' : 'wait_for_customer'),
        ];
    }

    public static function assertAgentCanSend(Conversation $c): void
    {
        if ($c->channel_type === ChannelType::Tiktok && class_exists(self::TIKTOK_WINDOW)) {
            (self::TIKTOK_WINDOW)::for($c)->assertCanSend();

            return;
        }

        $w = self::for($c);

        if (! $w['is_open']) {
            throw DomainException::make(
                'CHANNEL_WINDOW_CLOSED',
                $c->channel_type === ChannelType::Whatsapp ? __('inbox.errors.window_closed_whatsapp') : __('inbox.errors.window_closed'),
                409,
            );
        }
    }

    public static function privateReplyExpiresAt(CarbonInterface $commentedAt): CarbonInterface
    {
        return $commentedAt->copy()->addDays(self::PRIVATE_REPLY_DAYS);
    }
}
