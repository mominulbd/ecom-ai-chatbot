<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum ConversationStatus: string
{
    use EnumHelpers;

    case Open = 'open';
    case Pending = 'pending';
    case Closed = 'closed';
}
