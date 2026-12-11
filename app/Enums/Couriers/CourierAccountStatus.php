<?php

declare(strict_types=1);

namespace App\Enums\Couriers;

use App\Enums\Concerns\EnumHelpers;

enum CourierAccountStatus: string
{
    use EnumHelpers;

    case Connected = 'connected';
    case NeedsReauth = 'needs_reauth'; // token expired / 401
    case Error = 'error';
    case Disconnected = 'disconnected';
}
