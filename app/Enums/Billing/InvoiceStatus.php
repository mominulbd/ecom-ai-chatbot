<?php

declare(strict_types=1);

namespace App\Enums\Billing;

use App\Enums\Concerns\EnumHelpers;

enum InvoiceStatus: string
{
    use EnumHelpers;

    case Paid = 'paid';
    case Failed = 'failed';
    case Refunded = 'refunded';
}
