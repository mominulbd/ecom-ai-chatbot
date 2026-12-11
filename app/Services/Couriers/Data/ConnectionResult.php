<?php

declare(strict_types=1);

namespace App\Services\Couriers\Data;

final readonly class ConnectionResult
{
    /**
     * @param  array<string, int>  $rates  zone => charge_minor (synced rate card, when the API exposes it)
     * @param  list<array{id: string, name: string, address?: string|null}>  $stores
     */
    public function __construct(
        public bool $ok,
        public int $latencyMs,
        public ?string $message = null,
        public ?int $balanceMinor = null,
        public ?string $storeId = null,
        public ?string $storeName = null,
        public array $stores = [],
        public array $rates = [],
    ) {}
}
