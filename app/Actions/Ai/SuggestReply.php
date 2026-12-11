<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Exceptions\DomainException;
use App\Models\Conversation;
use App\Services\Ai\Engine\AgentEngine;
use App\Services\Ai\Engine\ConversationContext;

/**
 * Inbox composer "AI suggest": drafts a reply for the human agent with the real engine (tools + verifier), without
 * sending or storing anything. Runs even when the AI is paused or disabled for the thread.
 */
final class SuggestReply
{
    public function __construct(private readonly AgentEngine $engine, private readonly EnsureAiSettings $settings) {}

    public function handle(Conversation $conversation): string
    {
        $ctx = ConversationContext::load($conversation);
        $result = $this->engine->run($this->settings->handle(), [
            'history' => $ctx['history'],
            'channel' => $conversation->channel_type->value,
            'conversation_id' => $conversation->id,
            'contact' => $ctx['contact'],
            'summary' => $ctx['summary'],
            'is_first_ai_reply' => false,
            'mode' => 'suggest',
        ]);

        if ($result['status'] === 'skipped') {
            throw DomainException::make('AI_NOTHING_TO_SUGGEST', __('ai.errors.nothing_to_suggest'), 422);
        }
        if (($result['handoff']['reason'] ?? null) === 'ai_unavailable') {
            throw DomainException::make('AI_UNAVAILABLE', __('ai.errors.unavailable'), 503);
        }

        return trim((string) ($result['reply']['text'] ?? ''));
    }
}
