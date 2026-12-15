<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin;

use App\Actions\Channels\MetaCallbacks;
use App\Enums\ActorType;
use App\Enums\DataDeletionSource;
use App\Enums\DataDeletionStatus;
use App\Exceptions\DomainException;
use App\Models\DataDeletionRequest;
use App\Models\User;
use App\Support\Audit;

/**
 * Admin console · Compliance: re-run a Meta data-deletion callback that failed (or never finished).
 * The deletion itself is the idempotent MetaCallbacks::process(); the re-run is audited.
 */
final class RerunDataDeletion
{
    public function __construct(private readonly MetaCallbacks $callbacks) {}

    public function handle(DataDeletionRequest $request, User $admin): DataDeletionRequest
    {
        if ($request->source !== DataDeletionSource::MetaCallback) {
            throw DomainException::make('NOT_RERUNNABLE', __('admin_compliance.not_rerunnable'), 409);
        }

        if ($request->status === DataDeletionStatus::Completed || $request->resolved_at !== null) {
            throw DomainException::make('ALREADY_COMPLETED', __('admin_compliance.already_completed'), 409);
        }

        $request->forceFill(['attempts' => $request->attempts + 1])
            ->addTimeline('rerun', null, $admin->name)
            ->save();

        $this->callbacks->process($request);

        Audit::record('admin.data_deletion_rerun', $request, [
            'confirmation_code' => $request->confirmation_code,
            'attempt' => $request->attempts,
            'result' => $request->status->value,
        ], actor: ActorType::PlatformAdmin, workspaceId: $request->workspace_id);

        return $request;
    }
}
