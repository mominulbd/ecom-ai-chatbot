<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum AiProvider: string
{
    use EnumHelpers;

    case Openai = 'openai';
    case Anthropic = 'anthropic';
    case Gemini = 'gemini';
    case Xai = 'xai';
}
