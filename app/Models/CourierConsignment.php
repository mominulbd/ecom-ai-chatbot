<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\Couriers\ConsignmentStatus;
use App\Enums\Couriers\CourierCode;
use App\Models\Concerns\BelongsToWorkspace;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A parcel booked with a courier for an order.
 *
 * @property CourierCode $courier
 * @property ConsignmentStatus $status
 */
class CourierConsignment extends BaseModel
{
    use BelongsToWorkspace;

    /** @var array<string, mixed> */
    protected $attributes = ['meta' => '{}'];

    protected function casts(): array
    {
        return [
            'courier' => CourierCode::class,
            'status' => ConsignmentStatus::class,
            'cod_amount_minor' => 'integer',
            'delivery_charge_minor' => 'integer',
            'weight_grams' => 'integer',
            'booked_at' => 'datetime',
            'delivered_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'last_synced_at' => 'datetime',
            'meta' => 'array',
        ];
    }

    /**
     * @return BelongsTo<Order, $this>
     */
    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    /**
     * @return BelongsTo<CourierAccount, $this>
     */
    public function account(): BelongsTo
    {
        return $this->belongsTo(CourierAccount::class, 'courier_account_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function bookedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'booked_by');
    }

    /**
     * @return HasMany<CourierConsignmentEvent, $this>
     */
    public function events(): HasMany
    {
        return $this->hasMany(CourierConsignmentEvent::class, 'consignment_id')->orderBy('occurred_at');
    }
}
