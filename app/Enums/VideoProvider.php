<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum VideoProvider: string
{
    use EnumHelpers;

    case Youtube = 'youtube';
    case Bunny = 'bunny';
    case Url = 'url';
}
