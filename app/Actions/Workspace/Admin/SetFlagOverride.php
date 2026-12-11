<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin;

use App\Enums\ActorType;
use App\Models\FeatureFlag;
use App\Models\FeatureFlagOverride;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Audit;
use App\Support\Features;

/**
 * Set (or remove, with `$enabled = null`) a per-tenant override of a feature flag.
 */
final class SetFlagOverride
{
    public function handle(FeatureFlag $flag, Workspace $workspace, User $actor, ?bool $enabled, ?string $reason = null): ?FeatureFlagOverride
    {
        $existing = FeatureFlagOverride::query()
            ->where('feature_flag_id', $flag->id)
            ->where('workspace_id', $workspace->id)
            ->first();

        if ($enabled === null) {
            $existing?->delete();
            Audit::record('flag.override_removed', $flag, ['key' => $flag->key, 'before' => $existing?->enabled],
                reason: $reason, actor: ActorType::PlatformAdmin, workspaceId: $workspace->id);
            Features::flush();

            return null;
        }

        $override = FeatureFlagOverride::query()->updateOrCreate(
            ['feature_flag_id' => $flag->id, 'workspace_id' => $workspace->id],
            ['enabled' => $enabled, 'reason' => $reason, 'updated_by' => $actor->getKey()],
        );

        Audit::record('flag.override_set', $flag, ['key' => $flag->key, 'before' => $existing?->enabled, 'after' => $enabled],
            reason: $reason, actor: ActorType::PlatformAdmin, workspaceId: $workspace->id);

        Features::flush();

        return $override;
    }
}
