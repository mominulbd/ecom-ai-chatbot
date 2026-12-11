<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum DeliveryZoneKind: string
{
    use EnumHelpers;

    case InsideDhaka = 'inside_dhaka';
    case OutsideDhaka = 'outside_dhaka';
    case District = 'district';
    case Area = 'area';
}
