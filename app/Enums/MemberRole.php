<?php

declare(strict_types=1);

namespace App\Enums;

use App\Enums\Concerns\EnumHelpers;

enum MemberRole: string
{
    use EnumHelpers;

    case Owner = 'owner';
    case Admin = 'admin';
    case Agent = 'agent';

    /** Owner and admin may change workspace settings, channels, AI settings and billing. */
    public function canManageWorkspace(): bool
    {
        return $this !== self::Agent;
    }

    /** Owner and admin may invite, remove and re-role members. */
    public function canManageTeam(): bool
    {
        return $this !== self::Agent;
    }

    /** Only the owner may delete the workspace or transfer ownership. */
    public function isOwner(): bool
    {
        return $this === self::Owner;
    }
}
