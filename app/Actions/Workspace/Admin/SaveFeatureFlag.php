<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin;

use App\Enums\ActorType;
use App\Models\FeatureFlag;
use App\Models\User;
use App\Support\Audit;
use App\Support\Features;
use Illuminate\Support\Arr;

/**
 * Create or update a global feature flag (enable, % rollout, kill switch). Audited and cache-flushed.
 */
final class SaveFeatureFlag
{
    /**
     * @param  array{key?: string, description?: string|null, enabled?: bool, rollout_percent?: int, is_kill_switch?: bool}  $data
     */
    public function handle(?FeatureFlag $flag, User $actor, array $data, ?string $reason = null): FeatureFlag
    {
        $flag ??= new FeatureFlag(['key' => $data['key'] ?? '']);
        $before = $flag->exists ? Arr::only($flag->toArray(), ['enabled', 'rollout_percent', 'is_kill_switch', 'description']) : null;

        $attributes = Arr::only($data, ['description', 'enabled', 'rollout_percent', 'is_kill_switch']);
        if (array_key_exists('description', $attributes)) {
            $attributes['description'] = (string) $attributes['description'];
        }

        $flag->fill($attributes);
        $flag->updated_by = $actor->getKey();
        $flag->save();

        $after = Arr::only($flag->toArray(), ['enabled', 'rollout_percent', 'is_kill_switch', 'description']);
        $action = match (true) {
            $before === null => 'flag.created',
            $flag->is_kill_switch && ($before['enabled'] ?? null) !== $flag->enabled => $flag->enabled ? 'flag.kill_switch.on' : 'flag.kill_switch.off',
            default => 'flag.updated',
        };

        Audit::record($action, $flag, ['key' => $flag->key, 'before' => $before, 'after' => $after],
            reason: $reason, actor: ActorType::PlatformAdmin);

        Features::flush();

        return $flag;
    }
}
