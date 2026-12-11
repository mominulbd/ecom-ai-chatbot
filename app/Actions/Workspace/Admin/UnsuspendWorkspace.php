<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin;

use App\Enums\ActorType;
use App\Enums\WorkspaceStatus;
use App\Exceptions\DomainException;
use App\Models\Workspace;
use App\Support\Audit;

/**
 * Lift a tenant suspension (platform admin).
 */
final class UnsuspendWorkspace
{
    public function handle(Workspace $workspace, string $reason): Workspace
    {
        if ($workspace->status !== WorkspaceStatus::Suspended) {
            throw DomainException::make('NOT_SUSPENDED', __('admin.tenants.not_suspended'), 409);
        }

        $previous = $workspace->suspended_reason;
        $workspace->forceFill(['status' => WorkspaceStatus::Active, 'suspended_reason' => null])->save();

        Audit::record('admin.workspace_unsuspended', $workspace, ['from' => 'suspended', 'to' => 'active', 'previous_reason' => $previous],
            reason: $reason, actor: ActorType::PlatformAdmin, workspaceId: $workspace->id);

        return $workspace;
    }
}
