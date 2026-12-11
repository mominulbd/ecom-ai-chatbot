<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Enums\AiMode;
use App\Http\Resources\Inbox\ConversationResource;
use App\Models\Conversation;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;

/**
 * A human takes over: AI is paused for this thread (`ai_paused_reason = takeover`), optionally assigning it to
 * the actor. Idempotent.
 */
final class TakeOverConversation
{
    public function __construct(private readonly RecordSystemEvent $events) {}

    public function handle(Conversation $conversation, User $actor, bool $assignToMe = true, string $reason = 'takeover'): Conversation
    {
        return DB::transaction(function () use ($conversation, $actor, $assignToMe, $reason): Conversation {
            /** @var Conversation $c */
            $c = Conversation::query()->whereKey($conversation->id)->lockForUpdate()->firstOrFail();
            $assignee = $assignToMe ? $actor->id : $c->assignee_user_id;
            $wasAi = $c->ai_mode === AiMode::Ai;

            if (! $wasAi && $c->ai_paused_reason !== null && $assignee === $c->assignee_user_id) {
                return $c->fresh(ConversationResource::RELATIONS) ?? $c;
            }

            $c->forceFill([
                'ai_mode' => AiMode::Human,
                'ai_paused_reason' => $wasAi ? $reason : ($c->ai_paused_reason ?? $reason),
                'assignee_user_id' => $assignee,
            ])->save();

            if ($wasAi) {
                $this->events->handle($c, $reason === 'echo' ? 'ai_paused_echo' : 'takeover', ['name' => $actor->name], $actor);
            }

            Audit::record('conversation.taken_over', $c, ['reason' => $reason]);

            return BroadcastConversation::updated($c);
        });
    }
}
