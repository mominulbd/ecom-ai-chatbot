<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum SenderType: string
{
    use EnumHelpers;

    case Customer = 'customer';
    case Ai = 'ai';
    case Agent = 'agent';
    case System = 'system';
}
