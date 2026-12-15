<?php

declare(strict_types=1);

namespace App\Enums\Channels;

use App\Enums\Concerns\EnumHelpers;

/** WhatsApp slot priority: paid > pilot > trial (product plan §3 "Trial"). */
enum WaitlistPriority: string
{
    use EnumHelpers;

    case Paid = 'paid';
    case Pilot = 'pilot';
    case Trial = 'trial';

    /** Lower sorts first. */
    public function rank(): int
    {
        return match ($this) {
            self::Paid => 1,
            self::Pilot => 2,
            self::Trial => 3,
        };
    }
}
