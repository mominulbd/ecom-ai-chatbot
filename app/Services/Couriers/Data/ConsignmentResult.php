<?php

declare(strict_types=1);

namespace App\Services\Couriers\Data;

use App\Enums\Couriers\ConsignmentStatus;

final readonly class ConsignmentResult
{
    /**
     * @param  array<string, mixed>  $raw  sanitized courier response (no secrets)
     */
    public function __construct(
        public string $consignmentId,
        public ConsignmentStatus $status,
        public ?string $trackingCode = null,
        public ?string $rawStatus = null,
        public ?int $deliveryChargeMinor = null,
        public array $raw = [],
    ) {}
}
