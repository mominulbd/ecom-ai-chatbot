<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Couriers\RiskTier;
use App\Models\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Cached courier-history risk check for a phone number (BDCourier), valid until `expires_at` (24 h).
 *
 * @property RiskTier $tier
 * @property list<array{courier: string, name?: string, total: int, delivered: int, cancelled: int, rate: int|null}> $couriers `name` is missing on rows cached before it was stored
 */
class CustomerRiskCheck extends BaseModel
{
    use BelongsToWorkspace;

    protected $hidden = ['raw'];

    /** @var array<string, mixed> */
    protected $attributes = ['couriers' => '[]'];

    protected function casts(): array
    {
        return [
            'tier' => RiskTier::class,
            'total_parcels' => 'integer',
            'delivered_parcels' => 'integer',
            'cancelled_parcels' => 'integer',
            'success_rate' => 'integer',
            'couriers' => 'array',
            'raw' => 'array',
            'checked_at' => 'datetime',
            'expires_at' => 'datetime',
        ];
    }

    public function isFresh(): bool
    {
        return $this->expires_at->isFuture();
    }

    /**
     * @return BelongsTo<Contact, $this>
     */
    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }
}
