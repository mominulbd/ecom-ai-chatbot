<?php

declare(strict_types=1);

namespace App\Services\Meta\Data;

final readonly class SendOptions
{
    /**
     * @param  array{order?: string, confirm?: string, cancel?: string, details?: string, choose?: string}  $labels  Localized button labels
     */
    public function __construct(
        /** Messenger / Instagram HUMAN_AGENT tag (human agent replying 24 h..7 d after the customer). Never for AI. */
        public bool $humanAgentTag = false,
        /** Provider id of the message being replied to (IG reply_to / WA context). */
        public ?string $replyToExternalId = null,
        public string $locale = 'bn',
        public array $labels = [],
    ) {}

    public function withoutReply(): self
    {
        return new self($this->humanAgentTag, null, $this->locale, $this->labels);
    }
}
