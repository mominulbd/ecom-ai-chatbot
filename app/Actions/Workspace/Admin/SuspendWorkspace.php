<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin;

use App\Enums\ActorType;
use App\Enums\WorkspaceStatus;
use App\Exceptions\DomainException;
use App\Models\Workspace;
use App\Support\Audit;

/**
 * Suspend a tenant (platform admin). Members get 403 WORKSPACE_SUSPENDED until it is unsuspended.
 */
final class SuspendWorkspace
{
    public function handle(Workspace $workspace, string $reason): Workspace
    {
        if ($workspace->status === WorkspaceStatus::Suspended) {
            throw DomainException::make('ALREADY_SUSPENDED', __('admin.tenants.already_suspended'), 409);
        }

        $workspace->forceFill(['status' => WorkspaceStatus::Suspended, 'suspended_reason' => $reason])->save();

        Audit::record('admin.workspace_suspended', $workspace, ['from' => 'active', 'to' => 'suspended'],
            reason: $reason, actor: ActorType::PlatformAdmin, workspaceId: $workspace->id);

        return $workspace;
    }
}
