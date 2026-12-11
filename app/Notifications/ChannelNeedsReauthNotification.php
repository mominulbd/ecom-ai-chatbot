<?php

declare(strict_types=1);

namespace App\Notifications;

use App\Enums\MemberRole;
use App\Models\Channel;
use App\Models\Workspace;

/**
 * A channel's token expired / was revoked and must be reconnected. Send from CHANNELS when marking needs_reauth:
 *
 *     (new ChannelNeedsReauthNotification($channel))->notifyMembers($workspace, ChannelNeedsReauthNotification::ROLES);
 */
final class ChannelNeedsReauthNotification extends WorkspaceNotification
{
    /** Only owners and admins can reconnect channels. */
    public const array ROLES = [MemberRole::Owner, MemberRole::Admin];

    public function __construct(public readonly Channel $channel) {}

    public function kind(): string
    {
        return 'channel_reauth';
    }

    public function workspaceId(): string
    {
        return (string) $this->channel->workspace_id;
    }

    public function titleKey(): string
    {
        return 'workspace.notifications.messages.channel_reauth.title';
    }

    public function bodyKey(): string
    {
        return 'workspace.notifications.messages.channel_reauth.body';
    }

    public function params(): array
    {
        return ['channel' => (string) $this->channel->name, 'type' => (string) $this->channel->type->value];
    }

    public function url(): string
    {
        return '/channels';
    }

    public function meta(): array
    {
        return ['channel_id' => $this->channel->getKey(), 'channel_type' => $this->channel->type->value];
    }

    public function notifyAdmins(Workspace $workspace): void
    {
        $this->notifyMembers($workspace, self::ROLES);
    }
}
