<?php

declare(strict_types=1);

namespace App\Http\Resources\Couriers;

use App\Models\CourierAccount;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A connected courier. Never exposes credentials or tokens; `key_hint` is a masked key.
 *
 * @mixin CourierAccount
 */
class CourierAccountResource extends JsonResource
{
    /** @var array<string, mixed>|null per-courier stats from CourierOverview::perCourier() */
    public ?array $stats = null;

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $settings = $this->settings ?? [];

        return [
            'id' => $this->id,
            'courier' => $this->courier->value,
            'name' => $this->courier->label(),
            'status' => $this->status->value,
            'is_default' => $this->is_default,
            'is_backup' => $this->is_backup,
            'key_hint' => $this->key_hint,
            'store_id' => $this->store_id,
            'store_name' => $this->store_name,
            'usage_label' => $this->usage_label,
            'zones' => array_values((array) ($settings['zones'] ?? [])),
            'cod_sync' => (bool) ($settings['cod_sync'] ?? false),
            'stores' => array_values((array) ($settings['stores'] ?? [])),
            'balance_minor' => $this->balance_minor,
            'balance_formatted' => $this->balance_minor !== null ? Money::format($this->balance_minor) : null,
            'token_expires_at' => $this->token_expires_at?->toIso8601String(),
            'last_test' => $this->last_tested_at ? [
                'ok' => (bool) $this->last_test_ok,
                'latency_ms' => $this->last_test_latency_ms,
                'error' => $this->last_test_error,
                'tested_at' => $this->last_tested_at->toIso8601String(),
            ] : null,
            'webhook_url' => $this->courier->isDelivery() ? route('couriers.webhook', ['courier' => $this->courier->value]) : null,
            'stats' => $this->stats,
            'connected_at' => $this->created_at?->toIso8601String(),
        ];
    }

    /**
     * @param  array<string, mixed>|null  $stats
     */
    public function withStats(?array $stats): static
    {
        $this->stats = $stats;

        return $this;
    }
}
