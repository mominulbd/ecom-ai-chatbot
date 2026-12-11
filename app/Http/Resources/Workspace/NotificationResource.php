<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Notifications\WorkspaceNotification;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Notifications\DatabaseNotification;

/**
 * An in-app notification, rendered in the reader's locale.
 *
 * @mixin DatabaseNotification
 */
class NotificationResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        /** @var array<string, mixed> $data */
        $data = $this->data;
        $params = WorkspaceNotification::renderParams((array) ($data['params'] ?? []));

        return [
            'id' => $this->id,
            /** @var 'handoff'|'channel_reauth'|'order'|'invite_accepted'|string */
            'kind' => (string) ($data['kind'] ?? 'info'),
            'title' => isset($data['title_key']) ? __((string) $data['title_key'], $params) : (string) ($data['title'] ?? ''),
            'body' => isset($data['body_key']) ? __((string) $data['body_key'], $params) : (string) ($data['body'] ?? ''),
            'url' => $data['url'] ?? null,
            'meta' => (object) ($data['meta'] ?? []),
            'workspace_id' => $this->workspace_id,
            'read' => $this->read_at !== null,
            'read_at' => $this->read_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
