<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Enums\MemberRole;
use App\Models\Workspace;
use App\Notifications\WorkspaceNotification;
use Throwable;

/** Sends billing notifications to the workspace owner and admins. Never throws. */
final class Notifier
{
    public static function toManagers(Workspace $workspace, WorkspaceNotification $notification): void
    {
        try {
            $notification->notifyMembers($workspace, roles: [MemberRole::Owner, MemberRole::Admin]);
        } catch (Throwable $e) {
            report($e);
        }
    }
}
