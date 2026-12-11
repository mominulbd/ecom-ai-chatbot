<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum MediaKind: string
{
    use EnumHelpers;

    case Image = 'image';
    case Audio = 'audio';
    case Video = 'video';
    case File = 'file';
}
