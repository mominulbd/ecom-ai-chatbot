<?php

declare(strict_types=1);

namespace App\Services\Couriers\Data;

use App\Enums\Couriers\CourierZone;
use App\Models\Order;
use App\Support\Phone;

/**
 * Courier-agnostic parcel built from an order.
 */
final readonly class ParcelRequest
{
    public function __construct(
        public string $invoice,
        public string $recipientName,
        public string $recipientPhone, // local 11-digit (01XXXXXXXXX), what BD couriers expect
        public string $recipientAddress,
        public ?string $district,
        public ?string $area,
        public int $codMinor,
        public int $valueMinor,
        public int $weightGrams = 500,
        public int $quantity = 1,
        public string $deliveryType = 'home', // home | point | express
        public ?string $note = null,
        public ?string $itemDescription = null,
        /** @var array<string, mixed> courier-specific ids (city/zone/area/store) */
        public array $extra = [],
    ) {}

    /**
     * @param  array{weight_grams?: int|null, cod_minor?: int|null, note?: string|null, delivery_type?: string|null, extra?: array<string, mixed>}  $options
     */
    public static function fromOrder(Order $order, array $options = []): self
    {
        $order->loadMissing('items');
        $qty = (int) $order->items->sum('quantity');
        $desc = $order->items->map(fn ($i) => trim($i->product_name.($i->variant_title ? ' ('.$i->variant_title.')' : '')).' ×'.$i->quantity)->implode(', ');
        $phone = Phone::toLocal($order->customer_phone) ?? $order->customer_phone;
        $address = trim(implode(', ', array_filter([$order->shipping_address, $order->area, $order->district])));

        return new self(
            invoice: (string) $order->number,
            recipientName: $order->customer_name,
            recipientPhone: preg_replace('/\D+/', '', (string) $phone) ?: (string) $phone,
            recipientAddress: $address,
            district: $order->district,
            area: $order->area,
            codMinor: (int) ($options['cod_minor'] ?? self::codFor($order)),
            valueMinor: (int) $order->total_minor,
            weightGrams: max(100, (int) ($options['weight_grams'] ?? 500)),
            quantity: max(1, $qty),
            deliveryType: $options['delivery_type'] ?? 'home',
            note: $options['note'] ?? null,
            itemDescription: $desc !== '' ? mb_substr($desc, 0, 250) : null,
            extra: $options['extra'] ?? [],
        );
    }

    /** Amount to collect: total minus what was already paid in advance. */
    public static function codFor(Order $order): int
    {
        $status = $order->getAttribute('payment_status');
        if (($status instanceof \BackedEnum ? $status->value : $status) === 'paid') {
            return 0; // same rule as Commerce's OrderResource::cod_amount_minor
        }
        $paid = (int) ($order->getAttribute('paid_minor') ?? $order->getAttribute('advance_paid_minor') ?? 0);

        return max(0, (int) $order->total_minor - $paid);
    }

    public function zone(): CourierZone
    {
        return CourierZone::forAddress($this->district, $this->area);
    }

    /** Whole taka (couriers take BDT, not poisha). */
    public function codTaka(): int
    {
        return (int) round($this->codMinor / 100);
    }

    public function weightKg(): float
    {
        return round($this->weightGrams / 1000, 2);
    }
}
