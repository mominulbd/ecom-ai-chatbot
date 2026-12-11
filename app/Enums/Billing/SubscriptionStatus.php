<?php

declare(strict_types=1);

namespace App\Enums\Billing;

use App\Enums\Concerns\EnumHelpers;

enum SubscriptionStatus: string
{
    use EnumHelpers;

    case Trialing = 'trialing';
    case Active = 'active';
    case Grace = 'grace';
    case Expired = 'expired';
    case Free = 'free';
}
