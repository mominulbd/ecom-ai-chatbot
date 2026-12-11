<?php

declare(strict_types=1);

namespace App\Services\Couriers;

use App\Enums\Couriers\CourierCode;
use App\Services\Couriers\CarryBee\CarryBeeGateway;
use App\Services\Couriers\Contracts\CourierGateway;
use App\Services\Couriers\Exceptions\CourierNotSupported;
use App\Services\Couriers\OwnRider\OwnRiderGateway;
use App\Services\Couriers\Paperfly\PaperflyGateway;
use App\Services\Couriers\Pathao\PathaoGateway;
use App\Services\Couriers\RedX\RedXGateway;
use App\Services\Couriers\Steadfast\SteadfastGateway;

/**
 * Resolves the gateway for a courier code. Tests can swap one with `extend()`.
 */
class CourierManager
{
    /** @var array<string, class-string<CourierGateway>|CourierGateway> */
    private array $gateways = [
        'steadfast' => SteadfastGateway::class,
        'pathao' => PathaoGateway::class,
        'redx' => RedXGateway::class,
        'carrybee' => CarryBeeGateway::class,
        'paperfly' => PaperflyGateway::class,
        'own_rider' => OwnRiderGateway::class,
    ];

    public function for(CourierCode|string $code): CourierGateway
    {
        $key = $code instanceof CourierCode ? $code->value : $code;
        $g = $this->gateways[$key] ?? null;
        if ($g === null) {
            throw new CourierNotSupported(CourierCode::tryFrom($key)?->label() ?? $key, 'api');
        }
        if (is_string($g)) {
            $g = $this->gateways[$key] = app($g);
        }

        return $g;
    }

    public function has(CourierCode|string $code): bool
    {
        return isset($this->gateways[$code instanceof CourierCode ? $code->value : $code]);
    }

    public function extend(CourierCode|string $code, CourierGateway $gateway): void
    {
        $this->gateways[$code instanceof CourierCode ? $code->value : $code] = $gateway;
    }
}
