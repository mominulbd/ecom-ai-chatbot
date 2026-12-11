<?php

declare(strict_types=1);

namespace App\Enums\Billing;

use App\Enums\Concerns\EnumHelpers;

enum LedgerType: string
{
    use EnumHelpers;

    case Topup = 'topup';
    case Usage = 'usage';
    case Voice = 'voice';
    case Adjustment = 'adjustment';
    case PlanGrant = 'plan_grant';
    case ExpiryCheck = 'expiry_check';
}
