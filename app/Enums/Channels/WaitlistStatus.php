<?php

declare(strict_types=1);

namespace App\Enums\Channels;

use App\Enums\Concerns\EnumHelpers;

/** WhatsApp onboarding waitlist entry status. Waiting and Reserved are "open". */
enum WaitlistStatus: string
{
    use EnumHelpers;

    case Waiting = 'waiting';
    case Reserved = 'reserved';
    case Onboarded = 'onboarded';
    case Cancelled = 'cancelled';

    /** @return list<string> */
    public static function open(): array
    {
        return [self::Waiting->value, self::Reserved->value];
    }
}
