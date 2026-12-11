<?php

declare(strict_types=1);

namespace App\Http\Resources\Core;

use App\Models\Membership;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A workspace member (Membership with its user). Load with `$workspace->memberships()->with('user')`.
 *
 * @mixin Membership
 */
class MemberResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'name' => $this->user->name,
            'email' => $this->user->email,
            'avatar_url' => $this->user->avatar_url,
            'role' => $this->role->value,
            'availability' => $this->availability->value,
            'last_active_at' => $this->last_active_at?->toIso8601String(),
            'joined_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
