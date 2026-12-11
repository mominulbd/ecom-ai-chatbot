<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum PaymentStatus: string
{
    use EnumHelpers;

    case Unpaid = 'unpaid';
    case Paid = 'paid';
    case Refunded = 'refunded';
}
