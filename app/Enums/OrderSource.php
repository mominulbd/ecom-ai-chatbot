<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum OrderSource: string
{
    use EnumHelpers;

    case Messenger = 'messenger';
    case Instagram = 'instagram';
    case Whatsapp = 'whatsapp';
    case Comment = 'comment';
    case Manual = 'manual';
    case Ai = 'ai';
    case Chat = 'chat';
}
