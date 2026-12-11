<?php

declare(strict_types=1);

namespace App\Enums\Billing;

use App\Enums\Concerns\EnumHelpers;

enum BillingPaymentStatus: string
{
    use EnumHelpers;

    case Pending = 'pending';
    case PendingVerification = 'pending_verification';
    case Paid = 'paid';
    case Failed = 'failed';
    case Cancelled = 'cancelled';
    case Refunded = 'refunded';
}
