<?php

declare(strict_types=1);

namespace App\Enums\Billing;

use App\Enums\Concerns\EnumHelpers;

enum CheckoutMethod: string
{
    use EnumHelpers;

    case Bkash = 'bkash';
    case Nagad = 'nagad';
    case Card = 'card';
    case Rocket = 'rocket';
    case Manual = 'manual';
}
