<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Enums\ConversationStatus;
use App\Exceptions\DomainException;
use App\Models\Conversation;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;

/**
 * Resolve (closed) / reopen (open) / mark pending. A closed thread can only be reopened when the contact
 * identity has no other non-closed thread (one open thread per identity).
 */
final class UpdateConversationStatus
{
    public function __construct(private readonly RecordSystemEvent $events) {}

    public function handle(Conversation $conversation, ?User $actor, ConversationStatus $status, bool $withEvent = true): Conversation
    {
        return DB::transaction(function () use ($conversation, $actor, $status, $withEvent): Conversation {
            /** @var Conversation $c */
            $c = Conversation::query()->whereKey($conversation->id)->lockForUpdate()->firstOrFail();

            if ($c->status === $status) {
                return BroadcastConversation::updated($c);
            }

            if ($c->status === ConversationStatus::Closed) {
                $other = Conversation::query()->where('contact_identity_id', $c->contact_identity_id)
                    ->whereKeyNot($c->id)->where('status', '!=', ConversationStatus::Closed)->value('id');
                if ($other) {
                    throw DomainException::make('CONFLICT', __('inbox.errors.other_open_conversation'), 409);
                }
            }

            $before = $c->status;
            $c->forceFill([
                'status' => $status,
                'closed_at' => $status === ConversationStatus::Closed ? now() : null,
                'unread_count' => $status === ConversationStatus::Closed ? 0 : $c->unread_count,
            ])->save();

            if ($withEvent) {
                $this->events->handle($c, 'status_changed', ['status' => $status->value, 'by' => (string) $actor?->name], $actor);
            }
            Audit::record('conversation.status_changed', $c, ['from' => $before->value, 'to' => $status->value]);

            return BroadcastConversation::updated($c);
        });
    }
}
