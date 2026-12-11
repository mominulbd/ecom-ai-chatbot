<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace\Admin;

use App\Models\ImpersonationSession;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A support impersonation session (admin console log). `page_views` is attached by the query.
 *
 * @mixin ImpersonationSession
 */
class ImpersonationSessionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $status = match (true) {
            $this->ended_at !== null => $this->ended_at->equalTo($this->expires_at) ? 'expired' : 'ended',
            $this->expires_at->isPast() => 'expired',
            default => 'active',
        };

        return [
            'id' => $this->id,
            'mode' => $this->mode->value,
            'reason' => $this->reason,
            'ticket_ref' => $this->ticket_ref,
            'status' => $status,
            'started_at' => $this->started_at->toIso8601String(),
            'expires_at' => $this->expires_at->toIso8601String(),
            'ended_at' => $this->ended_at?->toIso8601String(),
            'page_views' => (int) ($this->page_views ?? 0),
            'admin' => $this->whenLoaded('admin', fn () => [
                'id' => $this->admin->id,
                'name' => $this->admin->name,
                'email' => $this->admin->email,
                'role' => $this->admin->platformAdmin?->role?->value,
            ]),
            'workspace' => $this->whenLoaded('workspace', fn () => $this->workspace === null ? null : [
                'id' => $this->workspace->id,
                'name' => $this->workspace->name,
                'slug' => $this->workspace->slug,
            ]),
        ];
    }
}
