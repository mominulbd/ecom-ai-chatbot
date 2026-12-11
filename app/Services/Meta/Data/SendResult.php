<?php

declare(strict_types=1);

namespace App\Services\Meta\Data;

final readonly class SendResult
{
    /**
     * @param  list<string>  $externalMessageIds  One id per platform message (long texts are split)
     */
    public function __construct(
        public array $externalMessageIds = [],
        public ?string $recipientId = null,
    ) {}

    public function firstId(): ?string
    {
        return $this->externalMessageIds[0] ?? null;
    }

    public function merge(self $other): self
    {
        return new self([...$this->externalMessageIds, ...$other->externalMessageIds], $this->recipientId ?? $other->recipientId);
    }
}
