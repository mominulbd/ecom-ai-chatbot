<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum ChannelStatus: string
{
    use EnumHelpers;

    case Active = 'active';
    case NeedsReauth = 'needs_reauth';
    case Error = 'error';
    case Disconnected = 'disconnected';
}
