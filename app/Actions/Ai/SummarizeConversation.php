<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Models\Conversation;
use App\Services\Ai\AiCallContext;
use App\Services\Ai\AiGateway;
use App\Services\Ai\AiUnavailable;
use App\Services\Ai\Engine\ConversationContext;
use App\Services\Ai\Engine\HandoffSummarizer;

/**
 * A short Bangla bullet summary of the conversation for agents (used at handoff and by the inbox). Stored as the
 * rolling `conversations.summary`. Falls back to a deterministic note when no AI provider works.
 */
final class SummarizeConversation
{
    public function __construct(private readonly AiGateway $ai) {}

    public function handle(Conversation $conversation): string
    {
        $ctx = ConversationContext::load($conversation, 40);
        $summarizer = new HandoffSummarizer($this->ai);

        try {
            $summary = $summarizer->summarize($ctx['history'], null, new AiCallContext(conversationId: $conversation->id));
        } catch (AiUnavailable) {
            return HandoffSummarizer::fallback($ctx['history'], (string) ($conversation->handoff_reason ?? 'model_requested'))['summary'];
        }

        if ($summary !== '') {
            $conversation->forceFill(['summary' => mb_substr($summary, 0, 4000)])->save();
        }

        return $summary;
    }
}
