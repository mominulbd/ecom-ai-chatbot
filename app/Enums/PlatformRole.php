<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum PlatformRole: string
{
    use EnumHelpers;

    case SuperAdmin = 'super_admin';
    case Support = 'support';
    case Engineer = 'engineer';
    case ContentManager = 'content_manager';
}
