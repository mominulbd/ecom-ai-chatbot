<?php

declare(strict_types=1);

namespace App\Enums\Billing;

use App\Enums\Concerns\EnumHelpers;

enum PaymentGateway: string
{
    use EnumHelpers;

    case SslCommerz = 'sslcommerz';
    case Bkash = 'bkash';
    case Manual = 'manual';
}
