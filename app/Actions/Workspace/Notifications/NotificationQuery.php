<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Notifications;

use App\Models\User;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Notifications\DatabaseNotification;

/**
 * The signed-in user's notifications for the current workspace (plus account-level ones), newest first.
 */
final class NotificationQuery
{
    /** Kinds shown as filter tabs in the notification centre. */
    public const array KINDS = ['handoff', 'order', 'channel_reauth', 'invite_accepted'];

    /**
     * @return Builder<DatabaseNotification>
     */
    public function for(User $user, ?string $filter = null): Builder
    {
        $workspaceId = CurrentWorkspace::id();

        return DatabaseNotification::query()
            ->where('notifiable_type', $user->getMorphClass())
            ->where('notifiable_id', $user->getKey())
            ->where(fn (Builder $q) => $q->whereNull('workspace_id')->when($workspaceId, fn (Builder $q) => $q->orWhere('workspace_id', $workspaceId)))
            ->when($filter === 'unread', fn (Builder $q) => $q->whereNull('read_at'))
            ->when(in_array($filter, self::KINDS, true), fn (Builder $q) => $q->where('data->kind', $filter))
            ->orderByDesc('created_at')
            ->orderByDesc('id');
    }

    public function markRead(User $user, DatabaseNotification $notification): DatabaseNotification
    {
        $notification->markAsRead();

        return $notification;
    }

    public function markAllRead(User $user): int
    {
        return $this->for($user)->whereNull('read_at')->update(['read_at' => now()]);
    }

    public function find(User $user, string $id): DatabaseNotification
    {
        /** @var DatabaseNotification */
        return $this->for($user)->whereKey($id)->firstOrFail();
    }
}
