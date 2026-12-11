<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum ReplyActor: string
{
    use EnumHelpers;

    case Ai = 'ai';
    case Agent = 'agent';
}
