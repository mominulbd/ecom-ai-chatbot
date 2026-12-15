<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin;

use App\Enums\ActorType;
use App\Enums\DataDeletionStatus;
use App\Exceptions\DomainException;
use App\Models\DataDeletionRequest;
use App\Models\User;
use App\Support\Audit;

/**
 * Admin console · Compliance: close a deletion request by hand (e.g. data removed manually, duplicate
 * callback). Marks it completed, so the public status page shows it as done, and records the reason.
 */
final class ResolveDataDeletion
{
    public function handle(DataDeletionRequest $request, User $admin, string $reason): DataDeletionRequest
    {
        if ($request->resolved_at !== null || $request->status === DataDeletionStatus::Completed) {
            throw DomainException::make('ALREADY_COMPLETED', __('admin_compliance.already_completed'), 409);
        }

        $from = $request->status->value;

        $request->forceFill([
            'status' => DataDeletionStatus::Completed,
            'completed_at' => now(),
            'resolved_at' => now(),
            'resolved_by' => $admin->id,
            'resolution_reason' => $reason,
        ])->addTimeline('resolved', $reason, $admin->name)->save();

        Audit::record('admin.data_deletion_resolved', $request, [
            'confirmation_code' => $request->confirmation_code,
            'from' => $from,
        ], reason: $reason, actor: ActorType::PlatformAdmin, workspaceId: $request->workspace_id);

        return $request;
    }
}
