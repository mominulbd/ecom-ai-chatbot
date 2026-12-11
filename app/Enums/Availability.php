<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum Availability: string
{
    use EnumHelpers;

    case Online = 'online';
    case Away = 'away';
    case Offline = 'offline';
}
