<?php

declare(strict_types=1);

namespace App\Services\Couriers\Data;

use App\Enums\Couriers\ConsignmentStatus;

final readonly class WebhookUpdate
{
    public function __construct(
        public ?string $consignmentId,
        public ?string $invoice,
        public ?ConsignmentStatus $status, // null = informational (tracking message only)
        public ?string $rawStatus = null,
        public ?string $message = null,
        public ?\DateTimeInterface $occurredAt = null,
        public ?int $deliveryChargeMinor = null,
        public ?string $eventId = null,
    ) {}
}
