<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum ImpersonationMode: string
{
    use EnumHelpers;

    case ReadOnly = 'read_only';
    case Write = 'write';
}
