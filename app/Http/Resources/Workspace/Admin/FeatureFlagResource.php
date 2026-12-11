<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace\Admin;

use App\Models\FeatureFlag;
use App\Models\FeatureFlagOverride;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A feature flag with its per-tenant overrides (admin flags editor).
 *
 * @mixin FeatureFlag
 */
class FeatureFlagResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'key' => $this->key,
            'description' => $this->description,
            'enabled' => $this->enabled,
            'rollout_percent' => $this->rollout_percent,
            'is_kill_switch' => $this->is_kill_switch,
            'updated_by' => $this->whenLoaded('updatedBy', fn () => $this->updatedBy?->name),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'overrides' => $this->whenLoaded('overrides', fn () => $this->overrides->map(fn (FeatureFlagOverride $o): array => [
                'id' => $o->id,
                'workspace_id' => $o->workspace_id,
                'workspace_name' => $o->workspace?->name,
                'enabled' => $o->enabled,
                'reason' => $o->reason,
                'updated_at' => $o->updated_at?->toIso8601String(),
            ])->values()->all()),
        ];
    }
}
