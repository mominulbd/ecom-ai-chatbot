<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Couriers\CourierAccountStatus;
use App\Enums\Couriers\CourierCode;
use App\Models\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/**
 * A workspace's connection to a courier (or the BDCourier fraud-check provider).
 * `credentials`, `access_token` and `refresh_token` are encrypted and hidden; never put them in a
 * resource, log or exception message.
 *
 * @property CourierCode $courier
 * @property CourierAccountStatus $status
 * @property array<string, mixed>|null $credentials
 * @property array<string, mixed> $settings
 */
class CourierAccount extends BaseModel
{
    use BelongsToWorkspace;

    protected $hidden = ['credentials', 'access_token', 'refresh_token', 'webhook_token_hash'];

    /** @var array<string, mixed> */
    protected $attributes = ['settings' => '{}'];

    protected function casts(): array
    {
        return [
            'courier' => CourierCode::class,
            'status' => CourierAccountStatus::class,
            'is_default' => 'boolean',
            'is_backup' => 'boolean',
            'credentials' => 'encrypted:array',
            'access_token' => 'encrypted',
            'refresh_token' => 'encrypted',
            'token_expires_at' => 'datetime',
            'settings' => 'array',
            'last_tested_at' => 'datetime',
            'last_test_ok' => 'boolean',
            'last_test_latency_ms' => 'integer',
            'balance_minor' => 'integer',
        ];
    }

    public function credential(string $key, mixed $default = null): mixed
    {
        return ($this->credentials ?? [])[$key] ?? $default;
    }

    public function setting(string $key, mixed $default = null): mixed
    {
        return ($this->settings ?? [])[$key] ?? $default;
    }

    public function isUsable(): bool
    {
        return $this->status === CourierAccountStatus::Connected;
    }

    /**
     * Issue a new webhook secret; only its sha256 is stored. Returns the plain secret (show once).
     */
    public function rotateWebhookSecret(): string
    {
        $plain = 'whk_'.Str::random(40);
        $this->webhook_token_hash = hash('sha256', $plain);

        return $plain;
    }

    /** Mask a key for display: "sf_live_••••8f2a". */
    public static function hint(?string $secret, int $prefix = 8): ?string
    {
        if (! $secret) {
            return null;
        }
        $secret = trim($secret);
        if (mb_strlen($secret) <= 8) {
            return '••••'.mb_substr($secret, -2);
        }

        return mb_substr($secret, 0, min($prefix, (int) floor(mb_strlen($secret) / 3))).'••••'.mb_substr($secret, -4);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function connectedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'connected_by');
    }

    /**
     * @return HasMany<CourierConsignment, $this>
     */
    public function consignments(): HasMany
    {
        return $this->hasMany(CourierConsignment::class);
    }
}
