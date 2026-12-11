<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum DataDeletionStatus: string
{
    use EnumHelpers;

    case Received = 'received';
    case Processing = 'processing';
    case Completed = 'completed';
    case Failed = 'failed';
}
