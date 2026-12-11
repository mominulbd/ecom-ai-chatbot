<?php

declare(strict_types=1);

namespace App\Enums\Couriers;

use App\Enums\Concerns\EnumHelpers;

enum CourierEventSource: string
{
    use EnumHelpers;

    case Booking = 'booking';
    case Webhook = 'webhook';
    case Poll = 'poll';
    case Manual = 'manual';
}
