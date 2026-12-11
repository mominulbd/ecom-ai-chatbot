<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Enums\AiMode;
use App\Enums\ConversationStatus;
use App\Enums\MessageDirection;
use App\Models\Conversation;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;

/**
 * Returns the thread to the AI (clears the handoff). With `$replyNow`, and when the customer is waiting inside
 * the 24 h window, dispatches App\Jobs\Ai\GenerateAiReply for the last customer message.
 */
final class GiveBackToAi
{
    public function __construct(private readonly RecordSystemEvent $events) {}

    public function handle(Conversation $conversation, User $actor, bool $replyNow = false): Conversation
    {
        $trigger = null;

        $c = DB::transaction(function () use ($conversation, $actor, $replyNow, &$trigger): Conversation {
            /** @var Conversation $c */
            $c = Conversation::query()->whereKey($conversation->id)->lockForUpdate()->firstOrFail();

            if ($c->ai_mode !== AiMode::Ai) {
                $c->forceFill(['ai_mode' => AiMode::Ai, 'ai_paused_reason' => null, 'handoff_reason' => null, 'handoff_at' => null])->save();
                $this->events->handle($c, 'giveback', ['name' => $actor->name], $actor);
                Audit::record('conversation.given_back', $c);
            }

            if ($replyNow && $c->status !== ConversationStatus::Closed && $c->last_message_direction === MessageDirection::Inbound && $c->windowOpen()) {
                $trigger = $c->messages()->where('direction', MessageDirection::Inbound)->orderByDesc('sent_at')->orderByDesc('id')->value('id');
            }

            return BroadcastConversation::updated($c);
        });

        $job = 'App\\Jobs\\Ai\\GenerateAiReply';
        if ($trigger !== null && class_exists($job)) {
            dispatch(new $job((string) $c->id, (string) $trigger));
        }

        return $c;
    }
}
