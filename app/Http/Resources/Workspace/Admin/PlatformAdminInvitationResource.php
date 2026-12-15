<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace\Admin;

use App\Models\PlatformAdminInvitation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A pending admin console invite.
 *
 * @mixin PlatformAdminInvitation
 */
class PlatformAdminInvitationResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => (string) $this->id,
            'email' => $this->email,
            'role' => $this->role->value,
            'role_label' => __('admin_admins.roles.'.$this->role->value),
            'status' => $this->status->value,
            'expired' => $this->isExpired(),
            'expires_at' => $this->expires_at->toIso8601String(),
            'last_sent_at' => $this->last_sent_at?->toIso8601String(),
            'reason' => $this->reason,
            'invited_by' => $this->whenLoaded('inviter', fn () => $this->inviter?->name),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
