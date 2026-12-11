<?php

declare(strict_types=1);

namespace App\Http\Resources\Core;

use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A workspace. `role` is the viewing user's role: from the membership pivot when loaded through
 * `$user->workspaces`, else from CurrentWorkspace when this is the current workspace.
 *
 * @mixin Workspace
 */
class WorkspaceResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $role = $this->membership->role
            ?? (CurrentWorkspace::id() === $this->id ? CurrentWorkspace::role() : null);

        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'logo_url' => $this->logo_url,
            'business_type' => $this->business_type,
            'phone' => $this->phone,
            'timezone' => $this->timezone,
            'default_locale' => $this->default_locale,
            'status' => $this->status->value,
            'plan' => $this->plan,
            'role' => $role?->value,
            'onboarded_at' => $this->onboarded_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
