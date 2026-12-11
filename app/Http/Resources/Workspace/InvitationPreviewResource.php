<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Enums\InvitationStatus;
use App\Models\Invitation;
use App\Models\Membership;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Str;

/**
 * What the accept-invite page shows (also for guests). `state`:
 * valid | expired | accepted | already_member | other_account.
 *
 * @mixin Invitation
 */
class InvitationPreviewResource extends JsonResource
{
    public static $wrap = null;

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var Workspace $workspace */
        $workspace = $this->workspace;
        $user = $request->user();
        $members = Membership::query()->where('workspace_id', $workspace->id)->with('user:id,name,avatar_url')->orderBy('created_at')->get();

        return [
            'state' => $this->state($user),
            'email' => $this->email,
            'role' => $this->role->value,
            'expires_at' => $this->expires_at->toIso8601String(),
            'account_exists' => User::query()->whereRaw('lower(email) = ?', [Str::lower($this->email)])->exists(),
            'inviter' => $this->inviter === null ? null : [
                'name' => $this->inviter->name,
                'email' => $this->inviter->email,
                'avatar_url' => $this->inviter->avatar_url,
                'role' => $this->inviter->roleIn($workspace)?->value,
            ],
            'workspace' => [
                'id' => $workspace->id,
                'name' => $workspace->name,
                'logo_url' => $workspace->logo_url,
                'business_type' => $workspace->business_type,
                'plan' => $workspace->plan,
                'members_count' => $members->count(),
                'members' => $members->take(4)->map(fn (Membership $m): array => [
                    'name' => $m->user->name,
                    'avatar_url' => $m->user->avatar_url,
                ])->values(),
            ],
            'current_user' => $user === null ? null : ['name' => $user->name, 'email' => $user->email],
        ];
    }

    public function state(?User $user): string
    {
        if ($user !== null && $user->isMemberOf($this->workspace_id)) {
            return 'already_member';
        }

        if ($this->status === InvitationStatus::Accepted) {
            return 'accepted';
        }

        if ($this->status !== InvitationStatus::Pending || $this->expires_at->isPast()) {
            return 'expired';
        }

        if ($user !== null && Str::lower($user->email) !== Str::lower($this->email)) {
            return 'other_account';
        }

        return 'valid';
    }
}
