<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum Locale: string
{
    use EnumHelpers;

    case Bn = 'bn';
    case En = 'en';
}
