<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\ActorType;
use App\Enums\OrderSource;
use App\Enums\OrderStatus;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Models\Concerns\BelongsToWorkspace;
use Database\Factories\OrderFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * COD order. `number` is per-workspace (Workspace::nextSequence('order')).
 */
class Order extends BaseModel
{
    /** @use HasFactory<OrderFactory> */
    use BelongsToWorkspace, HasFactory;

    /**
     * Mirrors the column defaults so a freshly created model has them before it is re-read.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'status' => 'draft',
        'source' => 'manual',
        'payment_status' => 'unpaid',
    ];

    protected function casts(): array
    {
        return [
            'status' => OrderStatus::class,
            'source' => OrderSource::class,
            'payment_method' => PaymentMethod::class,
            'payment_status' => PaymentStatus::class,
            'created_by_type' => ActorType::class,
            'number' => 'integer',
            'subtotal_minor' => 'integer',
            'delivery_charge_minor' => 'integer',
            'discount_minor' => 'integer',
            'total_minor' => 'integer',
            'advance_paid_minor' => 'integer',
            'confirmed_at' => 'datetime',
            'shipped_at' => 'datetime',
            'delivered_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'packed_at' => 'datetime',
            'returned_at' => 'datetime',
            'confirmation_requested_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<Contact, $this>
     */
    public function contact(): BelongsTo
    {
        return $this->belongsTo(Contact::class);
    }

    /**
     * @return BelongsTo<Conversation, $this>
     */
    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    /**
     * @return BelongsTo<DeliveryZone, $this>
     */
    public function deliveryZone(): BelongsTo
    {
        return $this->belongsTo(DeliveryZone::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }

    /**
     * @return HasMany<OrderItem, $this>
     */
    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    /**
     * @return HasMany<OrderEvent, $this>
     */
    public function events(): HasMany
    {
        return $this->hasMany(OrderEvent::class);
    }
}
