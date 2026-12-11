<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Team;

use App\Enums\MemberRole;
use App\Exceptions\DomainException;

/**
 * Team role rules (CONVENTIONS §2):
 *  - Owner manages everyone except themselves; only the owner transfers ownership or deletes the workspace.
 *  - Admin invites admins/agents, promotes agents to admin and removes agents; cannot change or remove other admins.
 *  - Agent cannot manage the team.
 *  - Nobody changes or removes the owner, or their own membership (use "leave").
 */
final class TeamRules
{
    /** Members + pending invitations per workspace (L1 pilot). */
    public const int MAX_MEMBERS = 25;

    /** Pending invitations per workspace (mailer abuse guard). */
    public const int MAX_PENDING_INVITATIONS = 50;

    public const int INVITATION_TTL_DAYS = 7;

    public static function assertCanManage(?MemberRole $actor, MemberRole $target): void
    {
        if ($target === MemberRole::Owner) {
            throw DomainException::make('OWNER_PROTECTED', __('workspace.team.errors.owner_protected'), 403);
        }

        if ($actor === MemberRole::Owner) {
            return;
        }

        if ($actor === MemberRole::Admin && $target === MemberRole::Agent) {
            return;
        }

        if ($actor === MemberRole::Admin) {
            throw DomainException::make('ADMIN_PROTECTED', __('workspace.team.errors.admin_protected'), 403);
        }

        throw DomainException::make('FORBIDDEN', __('workspace.team.errors.forbidden'), 403);
    }

    /** Roles the actor may grant through an invitation or a role change. */
    public static function assertCanGrant(?MemberRole $actor, MemberRole $role): void
    {
        if ($role === MemberRole::Owner) {
            throw DomainException::make('OWNER_PROTECTED', __('workspace.team.errors.owner_role'), 422, ['role' => [__('workspace.team.errors.owner_role')]]);
        }

        if ($actor === null || ! $actor->canManageTeam()) {
            throw DomainException::make('FORBIDDEN', __('workspace.team.errors.forbidden'), 403);
        }
    }
}
