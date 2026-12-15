<?php

declare(strict_types=1);

namespace App\Services\Workspace;

use App\Enums\PlatformRole;

/**
 * Read-only view of config('admin_permissions') for the "Roles & permissions" page (Figma 40:32259).
 * Reads the config defensively: role-major (`matrix.role.module = level`, `'*'` = approve everywhere)
 * or module-major (`module.role = level`) maps, labels as strings or `['label' => …]`. Without a config
 * it returns the §6.2 spec defaults and `source = 'default'`.
 */
final class AdminPermissionMatrix
{
    public const array LEVELS = ['none', 'view', 'edit', 'approve'];

    /** Figma row order + labels (used when the config has no module list). */
    private const array DEFAULT_MODULES = [
        'overview' => 'Overview',
        'tenants' => 'Tenants & detail',
        'impersonation' => 'Impersonation',
        'plans' => 'Plans & entitlements',
        'subscriptions' => 'Subscriptions',
        'payments' => 'Payments, refunds, manual',
        'usage' => 'Usage & AI cost',
        'credits' => 'Credit adjustments',
        'channels' => 'Channel health & WA slots',
        'webhooks' => 'Webhooks & DLQ replay',
        'delivery' => 'Delivery failures',
        'ai_review' => 'AI review & eval sets',
        'flags' => 'Feature flags',
        'announcements' => 'Announcements',
        'tickets' => 'Support tickets',
        'tutorials' => 'Video tutorial CMS',
        'system' => 'System health',
        'compliance' => 'Compliance & DSAR',
        'audit' => 'Audit logs',
        'admins' => 'Admin users & roles',
        'settings' => 'Platform settings',
    ];

    /** Short column headers (Figma). */
    private const array DEFAULT_ROLE_LABELS = [
        'super_admin' => 'Super Admin',
        'support' => 'Support',
        'billing' => 'Billing',
        'ai_reviewer' => 'AI Reviewer',
        'content_manager' => 'Content',
        'engineer' => 'Engineer',
        'auditor' => 'Auditor',
    ];

    /** Fallback matrix (§6.2), only used when config/admin_permissions.php is missing. */
    private const array DEFAULT_MATRIX = [
        'super_admin' => '*',
        'support' => ['overview' => 'view', 'tenants' => 'view', 'impersonation' => 'edit', 'subscriptions' => 'view', 'usage' => 'view', 'channels' => 'edit', 'webhooks' => 'view', 'delivery' => 'edit', 'announcements' => 'edit', 'tickets' => 'edit', 'system' => 'view', 'compliance' => 'view'],
        'billing' => ['overview' => 'view', 'tenants' => 'view', 'plans' => 'view', 'subscriptions' => 'edit', 'payments' => 'edit', 'usage' => 'edit', 'credits' => 'edit', 'tickets' => 'view', 'settings' => 'view'],
        'ai_reviewer' => ['overview' => 'view', 'usage' => 'view', 'ai_review' => 'edit'],
        'content_manager' => ['overview' => 'view', 'announcements' => 'edit', 'tutorials' => 'edit'],
        'engineer' => ['overview' => 'view', 'tenants' => 'view', 'usage' => 'view', 'channels' => 'edit', 'webhooks' => 'edit', 'delivery' => 'edit', 'ai_review' => 'view', 'flags' => 'edit', 'tickets' => 'view', 'system' => 'edit', 'settings' => 'view'],
        'auditor' => ['overview' => 'view', 'compliance' => 'view', 'audit' => 'view'],
    ];

    /** Sensitive actions card (§6.2). */
    private const array SENSITIVE = [
        ['action' => 'Impersonate with write access', 'rule' => 'Reason + ticket · Super Admin only'],
        ['action' => 'Refund', 'rule' => 'Reason · logged'],
        ['action' => 'Credit adjustment over ৳5,000', 'rule' => 'Two-person (Billing → Super Admin)'],
        ['action' => 'Plan price change', 'rule' => 'Two-person · new version, grandfathering'],
        ['action' => 'Tenant suspension', 'rule' => 'Reason · tenant notified'],
        ['action' => 'Data deletion / workspace delete', 'rule' => 'Two-person · 30-day recovery'],
    ];

    /**
     * @return array{source: string, roles: list<array{key: string, label: string}>, modules: list<array{key: string, label: string, levels: array<string, string>}>, sensitive: list<array{action: string, rule: string}>}
     */
    public static function build(): array
    {
        $config = config('admin_permissions');
        $config = is_array($config) && $config !== [] ? $config : null;
        $source = $config === null ? 'default' : 'config';

        $roleLabels = self::DEFAULT_ROLE_LABELS;
        foreach ((array) ($config['roles'] ?? []) as $key => $value) {
            if (is_string($key) && isset($roleLabels[$key])) {
                $label = is_array($value) ? ($value['label'] ?? null) : $value;
                if (is_string($label) && $label !== '') {
                    $roleLabels[$key] = $label;
                }
            }
        }

        $modules = [];
        $configModules = $config['modules'] ?? null;
        if (is_array($configModules) && $configModules !== []) {
            foreach ($configModules as $key => $value) {
                if (is_int($key) && is_string($value)) {
                    $modules[$value] = self::DEFAULT_MODULES[$value] ?? self::headline($value);
                } elseif (is_string($key)) {
                    $label = is_array($value) ? ($value['label'] ?? null) : $value;
                    $modules[$key] = is_string($label) && $label !== '' ? $label : (self::DEFAULT_MODULES[$key] ?? self::headline($key));
                }
            }
        }
        $modules = $modules ?: self::DEFAULT_MODULES;

        $matrix = self::roleMajor($config, array_keys($modules));
        if ($matrix === null) {
            $matrix = self::DEFAULT_MATRIX;
            $source = 'default';
        }

        $rows = [];
        foreach ($modules as $key => $label) {
            $levels = [];
            foreach (array_keys($roleLabels) as $role) {
                $levels[$role] = self::levelFor($matrix[$role] ?? null, $key, $role);
            }
            $rows[] = ['key' => (string) $key, 'label' => (string) $label, 'levels' => $levels];
        }

        $sensitive = $config['sensitive_actions'] ?? null;

        return [
            'source' => $source,
            'roles' => array_map(fn (string $k, string $l): array => ['key' => $k, 'label' => $l], array_keys($roleLabels), $roleLabels),
            'modules' => $rows,
            'sensitive' => is_array($sensitive) && array_is_list($sensitive) ? $sensitive : self::SENSITIVE,
        ];
    }

    /**
     * Find a role → module → level map in the config (`matrix`, `permissions`, or module-major `module.role`).
     *
     * @param  array<mixed>|null  $config
     * @param  list<string>  $modules
     * @return array<string, mixed>|null
     */
    private static function roleMajor(?array $config, array $modules): ?array
    {
        if ($config === null) {
            return null;
        }

        $roles = PlatformRole::values();

        foreach (['matrix', 'permissions', 'grants'] as $key) {
            $candidate = $config[$key] ?? null;
            if (! is_array($candidate) || $candidate === []) {
                continue;
            }

            if (array_intersect(array_keys($candidate), $roles) !== []) {
                return $candidate;
            }

            // module-major: module => [role => level] → transpose
            if (array_intersect(array_keys($candidate), $modules) !== []) {
                $out = [];
                foreach ($candidate as $module => $byRole) {
                    foreach ((array) $byRole as $role => $level) {
                        if (is_string($role)) {
                            $out[$role][$module] = $level;
                        }
                    }
                }

                return $out;
            }
        }

        return null;
    }

    private static function levelFor(mixed $grants, string $module, string $role): string
    {
        if ($grants === null) {
            return $role === PlatformRole::SuperAdmin->value ? 'approve' : 'none';
        }

        if ($grants === '*' || $grants === 'all') {
            return 'approve';
        }

        if (! is_array($grants)) {
            return self::normalize($grants);
        }

        return self::normalize($grants[$module] ?? $grants['*'] ?? 'none');
    }

    private static function normalize(mixed $level): string
    {
        if ($level instanceof \BackedEnum) {
            $level = $level->value;
        }

        if (is_int($level)) {
            return self::LEVELS[max(0, min(3, $level))];
        }

        $level = is_string($level) ? strtolower(trim($level)) : 'none';

        return in_array($level, self::LEVELS, true) ? $level : 'none';
    }

    private static function headline(string $key): string
    {
        return ucfirst(str_replace(['_', '-'], ' ', $key));
    }
}
