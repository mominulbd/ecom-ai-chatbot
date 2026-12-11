<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Http\Resources\Core\MemberResource;
use App\Models\Membership;
use Illuminate\Http\Request;

/**
 * A member on the Team page: MemberResource + 2FA, "you" flag and today's chat count.
 *
 * @mixin Membership
 */
class TeamMemberResource extends MemberResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            ...parent::toArray($request),
            'phone' => null,
            'is_you' => $this->user_id === $request->user()?->getKey(),
            'two_factor_enabled' => $this->user->two_factor_confirmed_at !== null,
            'last_login_at' => $this->user->last_login_at?->toIso8601String(),
            /** Conversations assigned to the member with activity today (Asia/Dhaka). */
            'chats_today' => (int) ($this->getAttribute('chats_today') ?? 0),
        ];
    }
}
