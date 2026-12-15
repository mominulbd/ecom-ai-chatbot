import { usePage } from '@inertiajs/react';

/**
 * Admin console permissions (config/admin_permissions.php, docs/01-product-plan-v2.md §6.2).
 * The server sends `admin_access` on every admin page (AdminController::render). The middleware
 * enforces the same matrix; this hook only hides actions the role cannot do.
 */
export type AdminAccessLevel = 'none' | 'view' | 'edit' | 'approve';

export type AdminModule =
    | 'overview'
    | 'tenants'
    | 'impersonation'
    | 'plans'
    | 'subscriptions'
    | 'payments'
    | 'usage'
    | 'credits'
    | 'channels'
    | 'webhooks'
    | 'delivery'
    | 'ai_review'
    | 'flags'
    | 'announcements'
    | 'tickets'
    | 'tutorials'
    | 'system'
    | 'compliance'
    | 'audit'
    | 'admins'
    | 'settings';

export type AdminRole =
    | 'super_admin'
    | 'support'
    | 'billing'
    | 'ai_reviewer'
    | 'content_manager'
    | 'engineer'
    | 'auditor';

/** The `admin_access` page prop. */
export type AdminAccessProp = {
    role: AdminRole | null;
    role_label: string | null;
    modules: Partial<Record<AdminModule, AdminAccessLevel>>;
    /** Flag keys with these prefixes are pricing flags: changing them needs `approve` on flags. */
    pricing_flag_prefixes?: string[];
};

const RANK: Record<AdminAccessLevel, number> = {
    none: 0,
    view: 1,
    edit: 2,
    approve: 3,
};

/** Admin sidebar item key (components/shell/admin-nav-items.ts) → permission module. */
export const ADMIN_NAV_MODULE: Record<string, AdminModule> = {
    overview: 'overview',
    tenants: 'tenants',
    tickets: 'tickets',
    impersonation: 'impersonation',
    plans: 'plans',
    subscriptions: 'subscriptions',
    payments: 'payments',
    credits: 'credits',
    ai_cost: 'usage',
    channels: 'channels',
    whatsapp: 'channels',
    webhooks: 'webhooks',
    delivery: 'delivery',
    system: 'system',
    ai_quality: 'ai_review',
    evals: 'ai_review',
    flags: 'flags',
    announcements: 'announcements',
    tutorials: 'tutorials',
    compliance: 'compliance',
    audit: 'audit',
    admins: 'admins',
    settings: 'settings',
};

export function hasAdminLevel(
    access: AdminAccessProp | null | undefined,
    module: AdminModule,
    level: Exclude<AdminAccessLevel, 'none'> = 'view',
): boolean {
    // Pages rendered outside AdminController do not send the prop: show the action, the server still guards it.
    if (!access) {
        return true;
    }

    return RANK[access.modules[module] ?? 'none'] >= RANK[level];
}

export function useAdminAccess() {
    const access = usePage<{ admin_access?: AdminAccessProp | null }>().props
        .admin_access;

    const can = (
        module: AdminModule,
        level: Exclude<AdminAccessLevel, 'none'> = 'view',
    ): boolean => hasAdminLevel(access, module, level);

    return {
        role: access?.role ?? null,
        roleLabel: access?.role_label ?? null,
        modules: access?.modules ?? {},
        can,
        canView: (module: AdminModule) => can(module, 'view'),
        canEdit: (module: AdminModule) => can(module, 'edit'),
        canApprove: (module: AdminModule) => can(module, 'approve'),
        /** Feature flags: Engineers edit non-pricing flags only; pricing flags need approve. */
        canEditFlag: (key: string) =>
            (access?.pricing_flag_prefixes ?? []).some((p) => key.startsWith(p))
                ? can('flags', 'approve')
                : can('flags', 'edit'),
        /** Sidebar filtering helper: may the admin open this nav item? */
        canOpenNav: (navKey: string) => {
            const module = ADMIN_NAV_MODULE[navKey];

            return module ? can(module, 'view') : can('admins', 'approve');
        },
    };
}
