<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum WorkspaceStatus: string
{
    use EnumHelpers;

    case Active = 'active';
    case Suspended = 'suspended';
}
