<?php

declare(strict_types=1);

use App\Models\Conversation;
use App\Models\User;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Broadcast;

/*
| Private channels (prefix "private-" on the wire):
|   workspace.{workspaceId}        workspace-wide events (new conversation, order, channel status)
|   conversation.{conversationId}  messages, typing, notes
|   user.{userId}                  personal notifications
| Web auth: POST /broadcasting/auth (session). Mobile: POST /api/v1/broadcasting/auth (bearer).
*/

Broadcast::channel('workspace.{workspaceId}', fn (User $user, string $workspaceId): bool => $user->isMemberOf($workspaceId));

Broadcast::channel('conversation.{conversationId}', function (User $user, string $conversationId): bool {
    $workspaceId = CurrentWorkspace::bypass(
        fn () => Conversation::query()->whereKey($conversationId)->value('workspace_id'),
    );

    return is_string($workspaceId) && $user->isMemberOf($workspaceId);
});

Broadcast::channel('user.{userId}', fn (User $user, string $userId): bool => (string) $user->getKey() === $userId);
