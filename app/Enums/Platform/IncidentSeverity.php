<?php

declare(strict_types=1);

namespace App\Enums\Platform;

use App\Enums\Concerns\EnumHelpers;

/** Platform incident severity (Admin → System health → Declare incident). */
enum IncidentSeverity: string
{
    use EnumHelpers;

    case Minor = 'minor';
    case Major = 'major';
    case Critical = 'critical';
}
