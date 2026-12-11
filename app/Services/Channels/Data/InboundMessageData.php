<?php

declare(strict_types=1);

namespace App\Services\Channels\Data;

use Carbon\CarbonImmutable;

/**
 * One normalized inbound (or echoed outbound) message from any channel (contract input of
 * App\Actions\Channels\RecordInboundMessage). Content uses the snake_case messages.content shape documented on
 * App\Services\Meta\Adapters\ChannelAdapter.
 */
final readonly class InboundMessageData
{
    /**
     * @param  array<string, mixed>  $content
     * @param  list<MediaRef>  $media
     * @param  array{source: ?string, type: ?string, ref: ?string, ad_id: ?string}|null  $referral
     * @param  array{id: ?string, url: ?string, mention: bool}|null  $story
     */
    public function __construct(
        /** Customer id on the channel (PSID / IGSID / wa_id). For echoes: the recipient. */
        public string $externalUserId,
        public string $externalMessageId,
        public array $content,
        public CarbonImmutable $occurredAt,
        /** false = an echo of a message the business sent from any client. */
        public bool $inbound = true,
        /** Echo origin: app | page_inbox | wa_business_app | other_app. */
        public ?string $origin = null,
        /** App that sent the echo (Messenger/IG `app_id`). */
        public ?string $appId = null,
        public array $media = [],
        public ?string $replyToExternalId = null,
        /** Display name when the payload carries it (WA contacts[].profile.name). */
        public ?string $profileName = null,
        public ?string $username = null,
        public ?array $referral = null,
        /** Delivered on the standby channel (another app owns the thread): store, never automate. */
        public bool $standby = false,
        /** WhatsApp Coexistence history sync: store, never automate. */
        public bool $historical = false,
        public ?array $story = null,
    ) {}

    public function isEcho(): bool
    {
        return ! $this->inbound;
    }

    /** Echo of a send made by our own app (reconcile only). */
    public function isOwnEcho(): bool
    {
        return $this->isEcho() && $this->origin === 'app';
    }

    public function suppressAutomation(): bool
    {
        return $this->standby || $this->historical;
    }

    public function text(): ?string
    {
        $t = $this->content['text'] ?? ($this->content['type'] === 'postback' ? ($this->content['title'] ?? null) : null);

        return is_string($t) && trim($t) !== '' ? $t : null;
    }

    public function postbackPayload(): ?string
    {
        return ($this->content['type'] ?? null) === 'postback' ? (string) ($this->content['payload'] ?? '') : null;
    }
}
