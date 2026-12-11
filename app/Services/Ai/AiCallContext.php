<?php

declare(strict_types=1);

namespace App\Services\Ai;

use App\Enums\AiProvider;

/**
 * Optional per-call metadata and overrides.
 *
 *     new AiCallContext(conversationId: $c->id, isReply: true)
 *     new AiCallContext(provider: AiProvider::Anthropic, model: 'claude-haiku-5-5')   // pin (no fallback)
 */
final readonly class AiCallContext
{
    public function __construct(
        /** Defaults to CurrentWorkspace::id(). */
        public ?string $workspaceId = null,
        public ?string $conversationId = null,
        public ?string $messageId = null,
        /** Counts as a customer-facing AI reply (the metering unit). */
        public bool $isReply = false,
        /** Pin a provider: only this one is tried. */
        public ?AiProvider $provider = null,
        /** Pin a model id (used with the first provider tried). */
        public ?string $model = null,
        public ?int $timeout = null,
    ) {}
}
