<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum DevicePlatform: string
{
    use EnumHelpers;

    case Ios = 'ios';
    case Android = 'android';
    case Web = 'web';
}
