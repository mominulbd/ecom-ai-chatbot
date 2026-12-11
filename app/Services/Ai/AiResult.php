<?php

declare(strict_types=1);

namespace App\Services\Ai;

use App\Enums\AiProvider;
use Illuminate\Support\Collection;
use Laravel\Ai\Responses\AgentResponse;

/**
 * Result of AiGateway::text() / structured().
 */
final readonly class AiResult
{
    /**
     * @param  array<string, mixed>|null  $structured  set by structured()
     * @param  Collection<int, mixed>  $toolCalls
     * @param  array<string, string>  $failovers  provider => error, for providers that failed before this one
     */
    public function __construct(
        public string $text,
        public ?array $structured,
        public AiProvider $provider,
        public string $model,
        public AiUsage $usage,
        public int $costUsdMicros,
        public int $latencyMs,
        public Collection $toolCalls,
        /** The raw laravel/ai response (steps, tool results, messages ...). */
        public AgentResponse $response,
        /** Providers that failed before this one succeeded: provider => error. */
        public array $failovers = [],
    ) {}
}
