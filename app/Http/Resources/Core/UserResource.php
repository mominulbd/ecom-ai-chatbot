<?php

declare(strict_types=1);

namespace App\Http\Resources\Core;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The signed-in user. `workspaces` (with the user's role in each) is included when loaded.
 *
 * @mixin User
 */
class UserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'avatar_url' => $this->avatar_url,
            'locale' => $this->locale->value,
            'email_verified' => $this->email_verified_at !== null,
            'is_platform_admin' => $this->is_platform_admin,
            'two_factor_enabled' => $this->two_factor_confirmed_at !== null,
            'current_workspace_id' => $this->current_workspace_id,
            'created_at' => $this->created_at?->toIso8601String(),
            'workspaces' => WorkspaceResource::collection($this->whenLoaded('workspaces')),
        ];
    }
}
