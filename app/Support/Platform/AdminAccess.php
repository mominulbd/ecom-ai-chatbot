<?php

declare(strict_types=1);

namespace App\Support\Platform;

use App\Enums\PlatformRole;
use App\Models\FeatureFlag;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Routing\Route;

/**
 * Admin console permissions (docs/01-product-plan-v2.md §6.2, config/admin_permissions.php).
 * Owned by the admin roles & permissions work.
 *
 *     AdminAccess::can($user, 'tenants', 'edit');      // view | edit | approve
 *     AdminAccess::canApprove($user, 'impersonation');  // write-mode impersonation, two-person actions
 *     Gate::allows('admin', ['flags', 'edit']);          // same check through the Gate
 *
 * Levels are ordered none < view < edit < approve; a higher level includes the lower ones.
 */
final class AdminAccess
{
    public const string NONE = 'none';

    public const string VIEW = 'view';

    public const string EDIT = 'edit';

    public const string APPROVE = 'approve';

    /** @var array<string, int> */
    private const array RANK = [self::NONE => 0, self::VIEW => 1, self::EDIT => 2, self::APPROVE => 3];

    /** The authenticated user, if any (typed helper for callers without a Request). */
    public static function user(): ?User
    {
        $user = auth()->user();

        return $user instanceof User ? $user : null;
    }

    /**
     * The admin's role; null for a non-admin (deactivated admins fail User::isPlatformAdmin()), or for a
     * platform admin without a `platform_admins` row when `admin_permissions.fallback_role` is not a role.
     */
    public static function role(?User $user): ?PlatformRole
    {
        if ($user === null || ! $user->isPlatformAdmin()) {
            return null;
        }

        $role = $user->platformAdmin?->role;

        if ($role instanceof PlatformRole) {
            return $role;
        }

        return PlatformRole::tryFrom((string) config('admin_permissions.fallback_role'));
    }

    /** The level the user has on a module (`none` for non-admins). */
    public static function level(?User $user, string $module): string
    {
        $role = self::role($user);

        return $role === null ? self::NONE : self::roleLevel($role, $module);
    }

    /** Matrix cell. Modules missing from a role's row are `none`; Super Admin (`*`) approves everything. */
    public static function roleLevel(PlatformRole $role, string $module): string
    {
        $row = config('admin_permissions.matrix.'.$role->value, []);

        if ($row === '*') {
            return self::APPROVE;
        }

        $level = is_array($row) ? ($row[$module] ?? self::NONE) : self::NONE;

        return is_string($level) && array_key_exists($level, self::RANK) ? $level : self::NONE;
    }

    public static function can(?User $user, string $module, string $level = self::VIEW): bool
    {
        return self::atLeast(self::level($user, $module), $level);
    }

    public static function canApprove(?User $user, string $module): bool
    {
        return self::can($user, $module, self::APPROVE);
    }

    /** Does `$has` satisfy `$needed`? (Asking for `none` means view: no level is granted by "none".) */
    public static function atLeast(string $has, string $needed): bool
    {
        return self::rank($has) >= max(1, self::rank($needed));
    }

    /**
     * Roles that have at least `$level` on `$module`.
     *
     * @return list<PlatformRole>
     */
    public static function rolesWith(string $module, string $level = self::VIEW): array
    {
        return array_values(array_filter(
            PlatformRole::cases(),
            fn (PlatformRole $role): bool => self::atLeast(self::roleLevel($role, $module), $level),
        ));
    }

    /**
     * Module for a route: the longest configured route-name prefix, or the `{module}` parameter of
     * `admin.coming-soon`. Null for an unmapped admin route (Super Admin only).
     */
    public static function moduleForRoute(Route $route): ?string
    {
        $name = (string) $route->getName();

        if ($name === 'admin.coming-soon') {
            /** @var array<string, string> $comingSoon */
            $comingSoon = config('admin_permissions.coming_soon', []);
            $slug = $route->parameter('module');

            return $comingSoon[is_string($slug) ? $slug : ''] ?? 'overview';
        }

        /** @var array<string, string> $map */
        $map = config('admin_permissions.routes', []);
        $best = null;
        $bestLength = -1;

        foreach ($map as $prefix => $module) {
            if (($name === $prefix || str_starts_with($name, $prefix.'.')) && strlen($prefix) > $bestLength) {
                $best = $module;
                $bestLength = strlen($prefix);
            }
        }

        return $best;
    }

    /**
     * Level a request needs: GET/HEAD/OPTIONS = view, anything else = edit; pricing feature flags need approve.
     */
    public static function requiredLevel(Request $request, string $module): string
    {
        if (in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true)) {
            return self::VIEW;
        }

        if ($module === 'flags' && self::isPricingFlag($request)) {
            return self::APPROVE;
        }

        return self::EDIT;
    }

    public static function isPricingFlagKey(string $key): bool
    {
        foreach (self::pricingFlagPrefixes() as $prefix) {
            if ($prefix !== '' && str_starts_with($key, $prefix)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Frontend payload (`admin_access` prop, see resources/js/hooks/use-admin-access.ts).
     *
     * @return array{role: string|null, role_label: string|null, modules: array<string, string>, pricing_flag_prefixes: list<string>}
     */
    public static function forFrontend(?User $user): array
    {
        $role = self::role($user);
        $modules = [];

        foreach (array_keys(self::modules()) as $module) {
            $modules[$module] = $role === null ? self::NONE : self::roleLevel($role, $module);
        }

        return [
            'role' => $role?->value,
            'role_label' => $role === null ? null : self::roleLabel($role),
            'modules' => $modules,
            'pricing_flag_prefixes' => self::pricingFlagPrefixes(),
        ];
    }

    /**
     * Full matrix for display (Roles & permissions page, Figma 40:32259): module → role → level.
     *
     * @return array<string, array<string, string>>
     */
    public static function matrix(): array
    {
        $matrix = [];

        foreach (array_keys(self::modules()) as $module) {
            foreach (PlatformRole::cases() as $role) {
                $matrix[$module][$role->value] = self::roleLevel($role, $module);
            }
        }

        return $matrix;
    }

    /**
     * @return array<string, string> module key → label
     */
    public static function modules(): array
    {
        /** @var array<string, string> $modules */
        $modules = config('admin_permissions.modules', []);

        return $modules;
    }

    public static function moduleLabel(string $module): string
    {
        return self::modules()[$module] ?? ucfirst(str_replace(['_', '-'], ' ', $module));
    }

    public static function roleLabel(PlatformRole $role): string
    {
        $label = config('admin_permissions.roles.'.$role->value);

        return is_string($label) ? $label : ucwords(str_replace('_', ' ', $role->value));
    }

    /**
     * @return list<string>
     */
    public static function levels(): array
    {
        return array_keys(self::RANK);
    }

    public static function rank(string $level): int
    {
        return self::RANK[$level] ?? 0;
    }

    /**
     * @return list<string>
     */
    private static function pricingFlagPrefixes(): array
    {
        $prefixes = config('admin_permissions.pricing_flag_prefixes', []);

        return array_values(array_filter(is_array($prefixes) ? $prefixes : [], 'is_string'));
    }

    private static function isPricingFlag(Request $request): bool
    {
        $flag = $request->route('flag');

        if ($flag instanceof FeatureFlag) {
            return self::isPricingFlagKey((string) $flag->getAttribute('key'));
        }

        if (is_string($flag)) {
            $key = FeatureFlag::query()->whereKey($flag)->value('key');

            return is_string($key) && self::isPricingFlagKey($key);
        }

        $key = $request->input('key');

        return is_string($key) && self::isPricingFlagKey($key);
    }
}
