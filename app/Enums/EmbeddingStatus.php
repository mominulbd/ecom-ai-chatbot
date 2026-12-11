<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum EmbeddingStatus: string
{
    use EnumHelpers;

    case Pending = 'pending';
    case Ready = 'ready';
    case Failed = 'failed';
}
