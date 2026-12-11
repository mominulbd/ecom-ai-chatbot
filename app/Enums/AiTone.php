<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum AiTone: string
{
    use EnumHelpers;

    case Friendly = 'friendly';
    case Professional = 'professional';
    case Warm = 'warm';
    case Energetic = 'energetic';
}
