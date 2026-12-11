<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

use App\Models\AiSetting;
use Closure;

/**
 * Server-side context shared by the agent tools. The workspace always comes from here (the current workspace),
 * never from model arguments.
 */
final class ToolContext
{
    /**
     * @param  Closure(string): (array{vector: list<float>, model: string}|null)  $embedQuery
     */
    public function __construct(
        public readonly AiSetting $settings,
        public readonly string $channel,
        public readonly TurnState $state,
        public readonly Closure $embedQuery,
        public readonly ?string $conversationId = null,
    ) {}
}
