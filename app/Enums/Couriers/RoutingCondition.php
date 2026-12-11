<?php

declare(strict_types=1);

namespace App\Enums\Couriers;

use App\Enums\Concerns\EnumHelpers;

enum RoutingCondition: string
{
    use EnumHelpers;

    case Zone = 'zone';                  // params.zones: [inside_dhaka|sub_area|outside_dhaka]
    case District = 'district';          // params.districts: ["Chattogram", …]
    case WeightOrValue = 'weight_or_value'; // params.weight_grams_gt, params.value_minor_gt
    case CodAbove = 'cod_above';         // params.cod_minor_gt
    case SuccessBelow = 'success_below'; // params.rate_lt (BDCourier success rate %)
    case Default = 'default';            // matches everything (last rule)
}
