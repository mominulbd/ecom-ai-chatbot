<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum KnowledgeSourceType: string
{
    use EnumHelpers;

    case Item = 'item';
    case Document = 'document';
}
