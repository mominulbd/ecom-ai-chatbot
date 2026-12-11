<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace\Admin;

use App\Models\WebhookEvent;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A webhook event in the admin webhook monitor (no message content: only the object/field summary).
 *
 * @mixin WebhookEvent
 */
class WebhookEventResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $entry = $this->body['entry'][0] ?? [];
        $field = $entry['changes'][0]['field'] ?? (isset($entry['messaging']) ? 'messages' : null);

        return [
            'id' => $this->id,
            'provider' => $this->provider->value,
            'object' => $this->object,
            'field' => $field,
            'status' => $this->status->value,
            'attempts' => $this->attempts,
            'signature_ok' => $this->signature_ok,
            'error' => $this->error,
            'workspace' => $this->whenLoaded('workspace', fn () => $this->workspace === null ? null : [
                'id' => $this->workspace->id,
                'name' => $this->workspace->name,
            ]),
            'received_at' => $this->received_at->toIso8601String(),
            'last_attempt_at' => $this->last_attempt_at?->toIso8601String(),
            'processed_at' => $this->processed_at?->toIso8601String(),
        ];
    }
}
