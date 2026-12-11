<?php

declare(strict_types=1);

namespace App\Services\Couriers\Data;

final readonly class Quote
{
    public function __construct(
        public int $chargeMinor,
        public ?int $codFeeMinor = null,
        public ?string $eta = null,
    ) {}
}
