<?php

declare(strict_types=1);

namespace App\Services\Ai;

use App\Enums\AiProvider;

/**
 * Result of AiGateway::transcribe().
 */
final readonly class AiTranscript
{
    public function __construct(
        public string $text,
        public AiProvider $provider,
        public string $model,
        public AiUsage $usage,
        public int $costUsdMicros,
    ) {}
}
