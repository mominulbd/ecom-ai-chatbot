<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Exceptions\DomainException;
use App\Models\Conversation;
use App\Models\User;
use App\Support\Audit;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;

/**
 * Assign / unassign. Agents may only assign to themselves or release their own conversation
 * (checked in AssignConversationRequest); the assignee must be a workspace member.
 */
final class AssignConversation
{
    public function __construct(private readonly RecordSystemEvent $events) {}

    public function handle(Conversation $conversation, User $actor, ?string $assigneeId): Conversation
    {
        return DB::transaction(function () use ($conversation, $actor, $assigneeId): Conversation {
            /** @var Conversation $c */
            $c = Conversation::query()->whereKey($conversation->id)->lockForUpdate()->firstOrFail();

            if ($c->assignee_user_id === $assigneeId) {
                return BroadcastConversation::updated($c);
            }

            $assignee = null;
            if ($assigneeId !== null) {
                $assignee = User::query()->find($assigneeId);
                if (! $assignee || ! $assignee->isMemberOf(CurrentWorkspace::get())) {
                    throw DomainException::make('VALIDATION_FAILED', __('inbox.errors.not_a_member'), 422, ['assignee_id' => [__('inbox.errors.not_a_member')]]);
                }
            }

            $before = $c->assignee_user_id;
            $c->forceFill(['assignee_user_id' => $assigneeId])->save();
            $this->events->handle($c, $assignee ? 'assigned' : 'unassigned', array_filter(['name' => $assignee?->name, 'by' => $actor->name]), $actor);
            Audit::record('conversation.assigned', $c, ['from' => $before, 'to' => $assigneeId]);

            return BroadcastConversation::updated($c);
        });
    }
}
