<?php

declare(strict_types=1);

namespace App\Services\Workspace;

use App\Models\User;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;

/**
 * Unread notification count for the bell (`counters.notifications` shared prop and the API).
 */
final class NotificationCounter
{
    public static function forRequest(Request $request): ?int
    {
        $user = $request->user();

        return $user instanceof User ? self::unread($user) : null;
    }

    public static function unread(User $user, ?string $workspaceId = null): int
    {
        $workspaceId ??= CurrentWorkspace::id();

        return DatabaseNotification::query()
            ->where('notifiable_type', $user->getMorphClass())
            ->where('notifiable_id', $user->getKey())
            ->whereNull('read_at')
            ->where(fn ($q) => $q->whereNull('workspace_id')->when($workspaceId, fn ($q) => $q->orWhere('workspace_id', $workspaceId)))
            ->count();
    }
}
