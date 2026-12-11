<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Team;

use App\Models\Invitation;
use App\Support\Tenancy\CurrentWorkspace;

/**
 * Finds an invitation (any status, any workspace) by the plain token from the email link.
 */
final class FindInvitationByToken
{
    public function handle(string $plainToken): ?Invitation
    {
        return CurrentWorkspace::bypass(fn (): ?Invitation => Invitation::query()
            ->with(['workspace', 'inviter'])
            ->where('token', hash('sha256', $plainToken))
            ->first());
    }
}
