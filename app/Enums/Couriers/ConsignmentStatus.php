<?php

declare(strict_types=1);

namespace App\Enums\Couriers;

use App\Enums\Concerns\EnumHelpers;
use App\Enums\OrderStatus;

/**
 * Normalised consignment status across couriers.
 */
enum ConsignmentStatus: string
{
    use EnumHelpers;

    case Pending = 'pending';          // created locally, not yet accepted by the courier
    case Booked = 'booked';            // accepted, waiting for pickup
    case PickedUp = 'picked_up';
    case InTransit = 'in_transit';
    case OutForDelivery = 'out_for_delivery';
    case Hold = 'hold';
    case Delivered = 'delivered';
    case PartialDelivered = 'partial_delivered';
    case Returned = 'returned';
    case Cancelled = 'cancelled';
    case Failed = 'failed';            // booking failed

    public function isFinal(): bool
    {
        return in_array($this, [self::Delivered, self::PartialDelivered, self::Returned, self::Cancelled, self::Failed], true);
    }

    public function isActive(): bool
    {
        return ! $this->isFinal();
    }

    /** Whether the parcel already left the merchant (cancel is no longer possible). */
    public function isPickedUp(): bool
    {
        return in_array($this, [self::PickedUp, self::InTransit, self::OutForDelivery, self::Hold, self::Delivered, self::PartialDelivered, self::Returned], true);
    }

    /** The order status this courier status implies (null = no change). */
    public function orderStatus(): ?OrderStatus
    {
        return match ($this) {
            self::PickedUp, self::InTransit, self::OutForDelivery, self::Hold => OrderStatus::Shipped,
            self::Delivered, self::PartialDelivered => OrderStatus::Delivered,
            self::Returned => OrderStatus::Returned,
            default => null,
        };
    }

    /** Progress order used to ignore out-of-order (older) webhook updates. */
    public function rank(): int
    {
        return match ($this) {
            self::Pending, self::Failed => 0,
            self::Booked => 1,
            self::PickedUp => 2,
            self::InTransit => 3,
            self::Hold => 4,
            self::OutForDelivery => 5,
            self::Delivered, self::PartialDelivered, self::Returned, self::Cancelled => 9,
        };
    }
}
