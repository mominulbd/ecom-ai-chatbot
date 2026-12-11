<?php

declare(strict_types=1);

namespace App\Enums\Billing;

use App\Enums\Concerns\EnumHelpers;

enum BillingCycle: string
{
    use EnumHelpers;

    case Monthly = 'monthly';
    case Annual = 'annual';
}
