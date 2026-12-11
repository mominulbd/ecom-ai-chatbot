<?php

declare(strict_types=1);

namespace App\Enums\Couriers;

use App\Enums\Concerns\EnumHelpers;

/**
 * Couriers we know about. `bdcourier` is the fraud-check data provider (not a delivery courier).
 */
enum CourierCode: string
{
    use EnumHelpers;

    case Steadfast = 'steadfast';
    case Pathao = 'pathao';
    case CarryBee = 'carrybee';
    case RedX = 'redx';
    case Paperfly = 'paperfly';
    case ECourier = 'ecourier';
    case DeliveryTiger = 'delivery_tiger';
    case OwnRider = 'own_rider';
    case BdCourier = 'bdcourier';

    public function label(): string
    {
        return match ($this) {
            self::Steadfast => 'Steadfast',
            self::Pathao => 'Pathao',
            self::CarryBee => 'CarryBee',
            self::RedX => 'RedX',
            self::Paperfly => 'Paperfly',
            self::ECourier => 'eCourier',
            self::DeliveryTiger => 'Delivery Tiger',
            self::OwnRider => __('couriers.own_rider'),
            self::BdCourier => 'BDCourier',
        };
    }

    /** Couriers that deliver parcels (excludes the BDCourier data provider). */
    public function isDelivery(): bool
    {
        return $this !== self::BdCourier;
    }

    /** Has an API adapter in this build (others are listed as "available" and connect manually / later). */
    public function hasAdapter(): bool
    {
        return in_array($this, [self::Steadfast, self::Pathao, self::RedX, self::CarryBee, self::Paperfly, self::OwnRider, self::BdCourier], true);
    }

    /** Public tracking page for a consignment, when the courier has one. */
    public function trackingUrl(?string $code): ?string
    {
        if (! $code) {
            return null;
        }

        return match ($this) {
            self::Steadfast => 'https://steadfast.com.bd/t/'.rawurlencode($code),
            self::Pathao => 'https://merchant.pathao.com/tracking?consignment_id='.rawurlencode($code),
            self::RedX => 'https://redx.com.bd/track-parcel/?trackingId='.rawurlencode($code),
            default => null,
        };
    }

    /** @return list<self> */
    public static function deliveryCases(): array
    {
        return array_values(array_filter(self::cases(), fn (self $c) => $c->isDelivery()));
    }
}
