<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\FeatureFlag;
use App\Models\FeatureFlagOverride;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\Cache;

/**
 * Feature flags (`feature_flags` + per-workspace `feature_flag_overrides`).
 *
 *     Features::enabled('ai.voice_notes');                 // current workspace
 *     Features::enabled('ai.voice_notes', $workspace);
 *     Features::forWorkspace($workspace);                  // ['key' => bool, ...] (shared to Inertia as `features`)
 *
 * Evaluation: unknown flag = false; kill switch off = false everywhere; workspace override wins;
 * otherwise `enabled` + deterministic rollout bucket (crc32 of key:workspace) < rollout_percent.
 * Flags are cached for 60 s; call Features::flush() after changing them.
 */
final class Features
{
    private const string CACHE_KEY = 'feature-flags:v1';

    public static function enabled(string $key, Workspace|string|null $workspace = null): bool
    {
        $workspaceId = $workspace instanceof Workspace ? $workspace->getKey() : ($workspace ?? CurrentWorkspace::id());

        return self::evaluate($key, $workspaceId, self::flags(), self::overrides($workspaceId));
    }

    /**
     * @return array<string, bool>
     */
    public static function forWorkspace(Workspace|string|null $workspace = null): array
    {
        $workspaceId = $workspace instanceof Workspace ? $workspace->getKey() : ($workspace ?? CurrentWorkspace::id());
        $flags = self::flags();
        $overrides = self::overrides($workspaceId);

        $result = [];
        foreach (array_keys($flags) as $key) {
            $result[$key] = self::evaluate($key, $workspaceId, $flags, $overrides);
        }

        return $result;
    }

    public static function flush(): void
    {
        Cache::forget(self::CACHE_KEY);
        Cache::forget(self::CACHE_KEY.':overrides');
    }

    /**
     * @param  array<string, array{id: string, enabled: bool, rollout_percent: int, is_kill_switch: bool}>  $flags
     * @param  array<string, bool>  $overrides
     */
    private static function evaluate(string $key, ?string $workspaceId, array $flags, array $overrides): bool
    {
        $flag = $flags[$key] ?? null;
        if ($flag === null) {
            return false;
        }

        if ($flag['is_kill_switch'] && ! $flag['enabled']) {
            return false;
        }

        if (array_key_exists($key, $overrides)) {
            return $overrides[$key];
        }

        if (! $flag['enabled']) {
            return false;
        }

        if ($flag['rollout_percent'] >= 100) {
            return true;
        }

        if ($workspaceId === null || $flag['rollout_percent'] <= 0) {
            return false;
        }

        return (crc32($key.':'.$workspaceId) % 100) < $flag['rollout_percent'];
    }

    /**
     * @return array<string, array{id: string, enabled: bool, rollout_percent: int, is_kill_switch: bool}>
     */
    private static function flags(): array
    {
        /** @var array<string, array{id: string, enabled: bool, rollout_percent: int, is_kill_switch: bool}> */
        return Cache::remember(self::CACHE_KEY, 60, static fn (): array => FeatureFlag::query()
            ->get(['id', 'key', 'enabled', 'rollout_percent', 'is_kill_switch'])
            ->mapWithKeys(static fn (FeatureFlag $f): array => [$f->key => [
                'id' => $f->id,
                'enabled' => $f->enabled,
                'rollout_percent' => $f->rollout_percent,
                'is_kill_switch' => $f->is_kill_switch,
            ]])->all());
    }

    /**
     * @return array<string, bool>
     */
    private static function overrides(?string $workspaceId): array
    {
        if ($workspaceId === null) {
            return [];
        }

        /** @var array<string, array<string, bool>> $all */
        $all = Cache::remember(self::CACHE_KEY.':overrides', 60, static function (): array {
            $map = [];
            FeatureFlagOverride::query()->with('flag:id,key')->get()->each(function (FeatureFlagOverride $o) use (&$map): void {
                if ($o->flag !== null) {
                    $map[$o->workspace_id][$o->flag->key] = $o->enabled;
                }
            });

            return $map;
        });

        return $all[$workspaceId] ?? [];
    }
}
