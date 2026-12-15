<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace\Admin;

use App\Models\PlatformAdmin;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

/**
 * A platform admin row (Admin users & roles). Reads `sessions_count` / `last_activity` from the list query.
 *
 * @mixin PlatformAdmin
 */
class PlatformAdminResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $user = $this->user;
        $lastActivity = $this->getAttribute('last_activity');
        $lastSeen = $lastActivity ? Carbon::createFromTimestamp((int) $lastActivity) : null;
        $lastLogin = $user?->last_login_at;

        if ($lastSeen !== null && ($lastLogin === null || $lastSeen->greaterThan($lastLogin))) {
            $lastLogin = $lastSeen;
        }

        return [
            'id' => (string) $this->id,
            'user_id' => (string) $this->user_id,
            'name' => $user?->name,
            'email' => $user?->email,
            'avatar_url' => $user?->avatar_url,
            'role' => $this->role->value,
            'role_label' => __('admin_admins.roles.'.$this->role->value),
            'two_factor_enabled' => $user?->two_factor_confirmed_at !== null,
            'two_factor_confirmed_at' => $user?->two_factor_confirmed_at?->toIso8601String(),
            'passkeys_count' => (int) ($this->getAttribute('passkeys_count') ?? 0),
            'last_login_at' => $lastLogin?->toIso8601String(),
            'sessions_count' => (int) ($this->getAttribute('sessions_count') ?? 0),
            'active' => $this->deactivated_at === null,
            'deactivated_at' => $this->deactivated_at?->toIso8601String(),
            'deactivated_reason' => $this->deactivated_reason,
            'is_self' => $request->user()?->getKey() === $this->user_id,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
