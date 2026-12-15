<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace\Admin;

use App\Enums\DataDeletionStatus;
use App\Models\DataDeletionRequest;
use App\Services\Workspace\AdminCompliance;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A Meta data-deletion callback / deauthorize event in the admin compliance queue. No message content.
 *
 * @mixin DataDeletionRequest
 */
class DataDeletionRequestResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $open = $this->resolved_at === null && $this->status !== DataDeletionStatus::Completed;
        $due = $this->created_at->addDays(AdminCompliance::SLA_DAYS);

        return [
            'id' => $this->id,
            'ref' => AdminCompliance::ref($this->resource),
            'source' => $this->source->value,
            'provider_user_id' => $this->provider_user_id,
            'confirmation_code' => $this->confirmation_code,
            'status_url' => route('data-deletion.status', ['code' => $this->confirmation_code]),
            'status' => $this->status->value,
            'open' => $open,
            'overdue' => $open && $due->isPast(),
            'error' => $this->error,
            'attempts' => (int) $this->attempts,
            'deleted' => [
                'channels' => (int) ($this->deleted['channels'] ?? $this->payload['channels'] ?? 0),
                'identities' => (int) ($this->deleted['identities'] ?? 0),
            ],
            'timeline' => array_values($this->timeline ?? []),
            'workspace' => $this->whenLoaded('workspace', fn () => $this->workspace === null ? null : [
                'id' => $this->workspace->id,
                'name' => $this->workspace->name,
            ]),
            'channel' => $this->whenLoaded('channel', fn () => $this->channel === null ? null : [
                'id' => $this->channel->id,
                'type' => $this->channel->type->value,
                'name' => $this->channel->name,
            ]),
            'resolution' => $this->resolved_at === null ? null : [
                'reason' => $this->resolution_reason,
                'by' => $this->relationLoaded('resolver') ? $this->resolver?->name : null,
                'at' => $this->resolved_at->toIso8601String(),
            ],
            'created_at' => $this->created_at->toIso8601String(),
            'due_at' => $due->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
        ];
    }
}
