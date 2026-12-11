<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum ReplyLanguage: string
{
    use EnumHelpers;

    case Auto = 'auto';
    case Bn = 'bn';
    case Banglish = 'banglish';
    case En = 'en';
}
