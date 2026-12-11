<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Enums\InvitationStatus;
use App\Models\Invitation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A team invitation. `status` is `expired` for pending invitations past `expires_at`.
 *
 * @mixin Invitation
 */
class InvitationResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $expired = $this->status === InvitationStatus::Pending && $this->expires_at->isPast();

        return [
            'id' => $this->id,
            'email' => $this->email,
            'role' => $this->role->value,
            /** @var 'pending'|'expired'|'accepted'|'rejected'|'canceled' */
            'status' => $expired ? 'expired' : $this->status->value,
            'expires_at' => $this->expires_at->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'inviter' => $this->whenLoaded('inviter', fn () => $this->inviter === null ? null : [
                'id' => $this->inviter->id,
                'name' => $this->inviter->name,
            ]),
        ];
    }
}
