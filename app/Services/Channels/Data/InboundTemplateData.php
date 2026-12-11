<?php

declare(strict_types=1);

namespace App\Services\Channels\Data;

use Carbon\CarbonImmutable;

/**
 * WhatsApp template lifecycle webhook (status / quality / category update).
 */
final readonly class InboundTemplateData
{
    public function __construct(
        /** status | quality | category */
        public string $update,
        public string $metaTemplateId,
        public CarbonImmutable $occurredAt,
        public ?string $name = null,
        public ?string $language = null,
        /** Normalized status (REINSTATED -> APPROVED); null when unknown. */
        public ?string $status = null,
        public ?string $rawStatus = null,
        public ?string $reason = null,
        public ?string $qualityRating = null,
        public ?string $category = null,
    ) {}
}
