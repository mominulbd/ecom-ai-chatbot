<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

use App\Services\Ai\AiResult;

/**
 * One generation attempt: the gateway result, the parsed structured output, the tool state and the verifier result.
 */
final class Generation
{
    /**
     * @param  array{reply: string, confidence: float, needs_human: bool, reason: string, product_ids: list<string>, quick_replies: list<string>, intent: string}  $output
     * @param  array{passed: bool, issues: list<string>, amounts_minor: list<int>, stock_claims: list<int>}  $verification
     */
    public function __construct(
        public readonly AiResult $result,
        public readonly array $output,
        public readonly TurnState $state,
        public readonly array $verification,
    ) {}
}
