<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum MessageDirection: string
{
    use EnumHelpers;

    case Inbound = 'inbound';
    case Outbound = 'outbound';
}
