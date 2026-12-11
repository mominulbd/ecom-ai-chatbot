<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum AiMode: string
{
    use EnumHelpers;

    case Ai = 'ai';
    case Human = 'human';
}
