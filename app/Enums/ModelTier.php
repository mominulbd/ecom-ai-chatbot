<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum ModelTier: string
{
    use EnumHelpers;

    case Small = 'small';
    case Standard = 'standard';
    case Pro = 'pro';
}
