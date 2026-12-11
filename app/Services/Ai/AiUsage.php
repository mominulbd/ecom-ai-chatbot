<?php

declare(strict_types=1);

namespace App\Services\Ai;

/**
 * Token / audio usage of one call.
 */
final readonly class AiUsage
{
    public function __construct(
        public int $inputTokens = 0,
        public int $outputTokens = 0,
        public int $cachedInputTokens = 0,
        public int $audioSeconds = 0,
    ) {}
}
