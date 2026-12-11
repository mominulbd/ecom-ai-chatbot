<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum Honorific: string
{
    use EnumHelpers;

    case Apni = 'apni';
    case Tumi = 'tumi';
}
