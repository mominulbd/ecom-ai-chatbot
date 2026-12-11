<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum ActorType: string
{
    use EnumHelpers;

    case User = 'user';
    case PlatformAdmin = 'platform_admin';
    case Ai = 'ai';
    case System = 'system';
}
