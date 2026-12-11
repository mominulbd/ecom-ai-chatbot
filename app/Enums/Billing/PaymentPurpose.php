<?php

declare(strict_types=1);

namespace App\Enums\Billing;

use App\Enums\Concerns\EnumHelpers;

enum PaymentPurpose: string
{
    use EnumHelpers;

    case Plan = 'plan';
    case Topup = 'topup';
    case OrderAdvance = 'order_advance';
}
