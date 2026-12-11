<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace\Admin;

use App\Models\AuditLog;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An audit log event for the admin audit viewer. `risk` is derived from the action name.
 *
 * @mixin AuditLog
 */
class AuditLogResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'action' => $this->action,
            'risk' => self::risk($this->action),
            'actor_type' => $this->actor_type->value,
            'actor' => $this->whenLoaded('actor', fn () => $this->actor === null ? null : [
                'id' => $this->actor->id,
                'name' => $this->actor->name,
                'email' => $this->actor->email,
                'is_platform_admin' => $this->actor->is_platform_admin,
            ]),
            'workspace' => $this->whenLoaded('workspace', fn () => $this->workspace === null ? null : [
                'id' => $this->workspace->id,
                'name' => $this->workspace->name,
            ]),
            'impersonation_id' => $this->impersonation_id,
            'target_type' => $this->target_type,
            'target_id' => $this->target_id,
            'reason' => $this->reason,
            'diff' => $this->diff,
            'ip' => $this->ip,
            'user_agent' => $this->user_agent,
            'request_id' => $this->request_id,
            'created_at' => $this->created_at->toIso8601String(),
        ];
    }

    /** low | medium | high | critical */
    public static function risk(string $action): string
    {
        return match (true) {
            str_contains($action, 'kill_switch'), str_contains($action, 'workspace_deleted'), str_contains($action, 'workspace.deleted') => 'critical',
            str_starts_with($action, 'admin.'), str_contains($action, 'impersonation.write'), str_contains($action, 'ownership'), str_contains($action, 'role_changed'), str_contains($action, 'flag') => 'high',
            str_contains($action, 'deleted'), str_contains($action, 'removed'), str_contains($action, 'disconnected'), str_contains($action, 'settings') => 'medium',
            default => 'low',
        };
    }
}
