<?php

declare(strict_types=1);

namespace App\Http\Resources\Platform;

use App\Models\PlatformIncident;
use App\Models\PlatformIncidentUpdate;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A platform incident with its timeline (newest first) for Admin → System health.
 *
 * @mixin PlatformIncident
 */
class IncidentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code(),
            'title' => $this->title,
            'message_en' => $this->message_en,
            'message_bn' => $this->message_bn,
            'severity' => $this->severity->value,
            'status' => $this->status,
            'show_banner' => $this->show_banner,
            'started_at' => $this->started_at->toIso8601String(),
            'resolved_at' => $this->resolved_at?->toIso8601String(),
            'duration_minutes' => (int) $this->started_at->diffInMinutes($this->resolved_at ?? now()),
            'declared_by' => $this->whenLoaded('declaredBy', fn () => $this->declaredBy?->name),
            'updates' => $this->whenLoaded('updates', fn () => $this->updates->sortByDesc('created_at')->map(fn (PlatformIncidentUpdate $u): array => [
                'id' => $u->id,
                'kind' => $u->kind,
                'body' => $u->body,
                'user' => $u->user?->name,
                'created_at' => $u->created_at->toIso8601String(),
            ])->values()->all()),
        ];
    }
}
