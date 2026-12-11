<?php

declare(strict_types=1);

namespace App\Services\Couriers\Data;

use App\Enums\Couriers\ConsignmentStatus;

final readonly class TrackResult
{
    public function __construct(
        public ConsignmentStatus $status,
        public ?string $rawStatus = null,
        public ?string $message = null,
        public ?\DateTimeInterface $occurredAt = null,
    ) {}
}
