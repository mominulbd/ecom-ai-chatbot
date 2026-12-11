<?php

declare(strict_types=1);

namespace App\Services\Commerce;

use App\Enums\OrderStatus;
use App\Enums\PaymentStatus;
use App\Support\BanglaDigits;

/**
 * Pure order rules: status transitions, stock effects, editability, totals.
 */
final class OrderRules
{
    /** @var array<string, list<string>> */
    public const array TRANSITIONS = [
        'draft' => ['confirmed', 'cancelled'],
        'confirmed' => ['packed', 'shipped', 'cancelled'],
        'packed' => ['shipped', 'cancelled'],
        'shipped' => ['delivered', 'returned'],
        'delivered' => ['returned'],
        'cancelled' => [],
        'returned' => [],
    ];

    public static function canTransition(OrderStatus $from, OrderStatus $to): bool
    {
        return in_array($to->value, self::TRANSITIONS[$from->value], true);
    }

    /** @return list<string> */
    public static function next(OrderStatus $from): array
    {
        return self::TRANSITIONS[$from->value];
    }

    /** Reserved (held) while confirmed or packed. */
    public static function holdsReservation(OrderStatus $s): bool
    {
        return $s === OrderStatus::Confirmed || $s === OrderStatus::Packed;
    }

    /** Units have physically left stock. */
    public static function isShippedOut(OrderStatus $s): bool
    {
        return $s === OrderStatus::Shipped || $s === OrderStatus::Delivered;
    }

    /** Items, customer and charges can be edited before packing. */
    public static function isEditable(OrderStatus $s): bool
    {
        return $s === OrderStatus::Draft || $s === OrderStatus::Confirmed;
    }

    /** reserve | sell | release | restock | none */
    public static function stockEffect(OrderStatus $from, OrderStatus $to): string
    {
        return match (true) {
            ! self::holdsReservation($from) && ! self::isShippedOut($from) && self::holdsReservation($to) => 'reserve',
            ! self::holdsReservation($from) && ! self::isShippedOut($from) && self::isShippedOut($to) => 'reserve_sell',
            self::holdsReservation($from) && self::isShippedOut($to) => 'sell',
            self::holdsReservation($from) && $to === OrderStatus::Cancelled => 'release',
            self::isShippedOut($from) && $to === OrderStatus::Returned => 'restock',
            default => 'none',
        };
    }

    public static function paymentStatusAfter(OrderStatus $to, PaymentStatus $current): PaymentStatus
    {
        return match (true) {
            $to === OrderStatus::Delivered => PaymentStatus::Paid,
            $to === OrderStatus::Returned && $current === PaymentStatus::Paid => PaymentStatus::Refunded,
            default => $current,
        };
    }

    /** Column stamped when an order enters a status. */
    public static function timestampColumn(OrderStatus $to): ?string
    {
        return match ($to) {
            OrderStatus::Confirmed => 'confirmed_at',
            OrderStatus::Packed => 'packed_at',
            OrderStatus::Shipped => 'shipped_at',
            OrderStatus::Delivered => 'delivered_at',
            OrderStatus::Cancelled => 'cancelled_at',
            OrderStatus::Returned => 'returned_at',
            default => null,
        };
    }

    /** "#1042", "1042", "১০৪২" → 1042. */
    public static function parseOrderNumber(string $q): ?int
    {
        $latin = ltrim(trim(BanglaDigits::toLatin($q)), '#');
        $latin = (string) preg_replace('/^[A-Za-z]+-?/', '', $latin);

        return preg_match('/^\d{1,9}$/', $latin) ? (int) $latin : null;
    }
}
