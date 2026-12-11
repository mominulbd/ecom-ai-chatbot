<?php

declare(strict_types=1);

namespace App\Services\TikTok;

use App\Enums\DeliveryStatus;
use App\Enums\MessageDirection;
use App\Exceptions\DomainException;
use App\Models\Conversation;
use App\Models\Message;
use Carbon\CarbonImmutable;

/**
 * TikTok Business Messaging limits ("Messaging limits for Business Messaging API", official docs):
 *
 * - The business can never start a conversation: at least one customer message must exist.
 * - After the customer's FIRST message: at most 10 business messages within 48 h.
 * - After each customer REPLY (a customer message that follows a business message): unlimited for 48 h.
 * - After 48 h without a customer message: at most 3 more business messages until the customer writes again.
 *
 * TikTok applies these to non-mutual-follow conversations. We cannot see "mutual follow" reliably, so we always
 * apply them (conservative). Failed sends do not count.
 */
final readonly class TikTokDmWindow
{
    public const int WINDOW_HOURS = 48;

    public const int FIRST_MESSAGE_LIMIT = 10;

    public const int AFTER_WINDOW_LIMIT = 3;

    /**
     * @param  'open'|'limited'|'after_window'|'closed'  $state
     */
    public function __construct(
        public string $state,
        /** Messages the business may still send now; null = unlimited. */
        public ?int $remaining,
        public ?CarbonImmutable $lastCustomerMessageAt,
        public ?CarbonImmutable $windowEndsAt,
        /** Machine reason when no message can be sent: WINDOW_CLOSED (never initiated / 3 used) or TIKTOK_DM_LIMIT_REACHED (10 used). */
        public ?string $blockedCode,
    ) {}

    /**
     * @param  string|null  $excludeMessageId  The queued message being sent right now (it must not count against itself)
     */
    public static function for(Conversation $conversation, ?CarbonImmutable $now = null, ?string $excludeMessageId = null): self
    {
        $now ??= CarbonImmutable::now();

        $lastInbound = Message::query()
            ->where('conversation_id', $conversation->id)
            ->where('direction', MessageDirection::Inbound)
            ->max('sent_at');

        if ($lastInbound === null) {
            return new self('closed', 0, null, null, 'WINDOW_CLOSED');
        }

        $last = CarbonImmutable::parse($lastInbound);
        $windowEnd = $last->addHours(self::WINDOW_HOURS);
        $outbound = fn () => Message::query()
            ->where('conversation_id', $conversation->id)
            ->where('direction', MessageDirection::Outbound)
            ->where('delivery_status', '!=', DeliveryStatus::Failed)
            ->when($excludeMessageId !== null, fn ($q) => $q->whereKeyNot($excludeMessageId));

        if ($now->lessThanOrEqualTo($windowEnd)) {
            // A "reply" = the customer wrote after the business had already written.
            $isReply = $outbound()->where('sent_at', '<', $last)->exists();
            if ($isReply) {
                return new self('open', null, $last, $windowEnd, null);
            }
            $used = $outbound()->where('sent_at', '>=', $last)->count();
            $remaining = max(0, self::FIRST_MESSAGE_LIMIT - $used);

            return new self('limited', $remaining, $last, $windowEnd, $remaining === 0 ? 'TIKTOK_DM_LIMIT_REACHED' : null);
        }

        $used = $outbound()->where('sent_at', '>', $windowEnd)->count();
        $remaining = max(0, self::AFTER_WINDOW_LIMIT - $used);

        return new self($remaining > 0 ? 'after_window' : 'closed', $remaining, $last, $windowEnd, $remaining === 0 ? 'WINDOW_CLOSED' : null);
    }

    public function canSend(): bool
    {
        return $this->blockedCode === null;
    }

    /**
     * @throws DomainException WINDOW_CLOSED | TIKTOK_DM_LIMIT_REACHED (409)
     */
    public function assertCanSend(): void
    {
        if ($this->blockedCode === 'TIKTOK_DM_LIMIT_REACHED') {
            throw DomainException::make('TIKTOK_DM_LIMIT_REACHED', __('tiktok.errors.dm_limit_reached'), 409);
        }
        if ($this->blockedCode !== null) {
            throw DomainException::make('WINDOW_CLOSED', $this->lastCustomerMessageAt === null
                ? __('tiktok.errors.dm_no_initiation')
                : __('tiktok.errors.dm_window_closed'), 409);
        }
    }

    /**
     * @return array{state: string, remaining: ?int, last_customer_message_at: ?string, window_ends_at: ?string, can_send: bool, blocked_code: ?string}
     */
    public function toArray(): array
    {
        return [
            'state' => $this->state,
            'remaining' => $this->remaining,
            'last_customer_message_at' => $this->lastCustomerMessageAt?->toIso8601String(),
            'window_ends_at' => $this->windowEndsAt?->toIso8601String(),
            'can_send' => $this->canSend(),
            'blocked_code' => $this->blockedCode,
        ];
    }
}
