<?php

declare(strict_types=1);

namespace App\Services\Channels\Data;

use Carbon\CarbonImmutable;

/**
 * Delivery / read status for outbound messages (WA statuses, Messenger deliveries + read watermarks, IG seen).
 */
final readonly class InboundStatusData
{
    /**
     * @param  list<string>  $externalMessageIds
     * @param  array{code: string, title: ?string}|null  $error
     */
    public function __construct(
        public string $externalUserId,
        /** sent | delivered | read | failed */
        public string $status,
        public CarbonImmutable $occurredAt,
        public array $externalMessageIds = [],
        /** Messenger watermark: everything sent before this instant. */
        public ?CarbonImmutable $watermark = null,
        public ?array $error = null,
    ) {}
}
