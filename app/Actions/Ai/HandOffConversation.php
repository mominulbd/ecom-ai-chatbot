<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Actions\Inbox\BroadcastConversation;
use App\Actions\Inbox\RecordSystemEvent;
use App\Enums\AiMode;
use App\Enums\ConversationStatus;
use App\Models\Conversation;
use App\Services\Ai\Engine\Escalation;
use App\Support\Audit;

/**
 * AI → human handoff: pauses the AI on the thread (`ai_mode = human`, `ai_paused_reason = handoff`), stores the
 * reason and the agent summary, adds a system line and broadcasts `conversation.updated`. Call inside a transaction
 * holding the conversation lock (or standalone; it is idempotent per reason).
 */
final class HandOffConversation
{
    public function __construct(private readonly RecordSystemEvent $events) {}

    /**
     * @param  string  $reason  detailed engine reason (e.g. explicit_human_request); stored as its category
     *                          (Escalation::CATEGORIES) in handoff_reason, the detail goes to the system event.
     */
    public function handle(Conversation $c, string $reason, ?string $summary = null): Conversation
    {
        $detail = $reason;
        $reason = Escalation::category($reason);
        $c->forceFill([
            'ai_mode' => AiMode::Human,
            'ai_paused_reason' => 'handoff',
            'handoff_reason' => mb_substr($reason, 0, 200),
            'handoff_summary' => $summary !== null && $summary !== '' ? mb_substr($summary, 0, 4000) : null,
            'handoff_at' => now(),
            'status' => ConversationStatus::Open,
        ])->save();

        $this->events->handle($c, 'handoff', ['reason' => $reason, 'detail' => $detail]);
        Audit::record('conversation.ai_handoff', $c, ['reason' => $reason, 'detail' => $detail]);

        return BroadcastConversation::updated($c);
    }
}
