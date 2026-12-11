<?php

declare(strict_types=1);

namespace App\Notifications;

use App\Models\Membership;

/**
 * Someone accepted an invitation and joined the workspace (sent to the inviter, owners and admins).
 */
final class InvitationAcceptedNotification extends WorkspaceNotification
{
    public function __construct(public readonly Membership $membership) {}

    public function kind(): string
    {
        return 'invite_accepted';
    }

    public function workspaceId(): string
    {
        return (string) $this->membership->workspace_id;
    }

    public function titleKey(): string
    {
        return 'workspace.notifications.messages.invite_accepted.title';
    }

    public function bodyKey(): string
    {
        return 'workspace.notifications.messages.invite_accepted.body';
    }

    public function params(): array
    {
        $this->membership->loadMissing('user');

        return [
            'name' => $this->membership->user->name,
            // Translated (workspace.team.roles.*) by NotificationResource.
            'role' => $this->membership->role->value,
        ];
    }

    public function url(): string
    {
        return '/team';
    }

    public function meta(): array
    {
        return ['user_id' => $this->membership->user_id, 'role' => $this->membership->role->value];
    }
}
