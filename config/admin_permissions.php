<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| Admin console roles & permission matrix
|--------------------------------------------------------------------------
|
| docs/01-product-plan-v2.md §6.2 and Figma 19 Admin Console "Roles & permissions" (40:32259):
| 7 roles × 21 modules, each cell one of none | view | edit | approve (ordered, a higher level
| includes the lower ones). Enforced by App\Http\Middleware\EnsureAdminPermission (route name →
| module, GET/HEAD = view, anything else = edit) and App\Support\Platform\AdminAccess (actions ask
| for `approve` explicitly, e.g. write-mode impersonation, two-person actions).
|
*/

return [

    'levels' => ['none', 'view', 'edit', 'approve'],

    /*
    | Role used for a platform admin (`users.is_platform_admin`) that has no `platform_admins` row.
    | Before roles existed every platform admin had full access, so the default keeps that behaviour
    | for legacy rows. Set ADMIN_FALLBACK_ROLE=none in production once every admin has a role row
    | (`php artisan` admin creation and the seeder always create one).
    */
    'fallback_role' => env('ADMIN_FALLBACK_ROLE', 'super_admin'),

    /** Display labels (Figma column headers). */
    'roles' => [
        'super_admin' => 'Super Admin',
        'support' => 'Support',
        'billing' => 'Billing',
        'ai_reviewer' => 'AI Reviewer',
        'content_manager' => 'Content',
        'engineer' => 'Engineer',
        'auditor' => 'Auditor',
    ],

    /** The 21 modules, in Figma row order. */
    'modules' => [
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
    ],

    /*
    | Route-name prefix → module (longest prefix wins). Covers the admin route name contract.
    | A route under `admin.` that matches nothing is Super Admin only (fail closed).
    */
    'routes' => [
        'admin.overview' => 'overview',
        'admin.tenants' => 'tenants',
        'admin.impersonation' => 'impersonation',
        'admin.channels' => 'channels',
        'admin.whatsapp' => 'channels',
        'admin.webhooks' => 'webhooks',
        'admin.delivery' => 'delivery',
        'admin.ai-cost' => 'usage',
        'admin.usage' => 'usage',
        'admin.flags' => 'flags',
        'admin.audit' => 'audit',
        'admin.billing' => 'subscriptions',
        'admin.billing.subscriptions' => 'subscriptions',
        'admin.billing.workspaces' => 'subscriptions',
        'admin.billing.plans' => 'plans',
        'admin.billing.promos' => 'plans',
        'admin.billing.payments' => 'payments',
        'admin.billing.invoices' => 'payments',
        'admin.billing.refunds' => 'payments',
        'admin.billing.credits' => 'credits',
        'admin.credits' => 'credits',
        'admin.system' => 'system',
        'admin.compliance' => 'compliance',
        'admin.admins' => 'admins',
        'admin.settings' => 'settings',
        'admin.evals' => 'ai_review',
        'admin.ai-quality' => 'ai_review',
        'admin.tickets' => 'tickets',
        'admin.announcements' => 'announcements',
        'admin.tutorials' => 'tutorials',
    ],

    /** `admin.coming-soon` pages: the `{module}` route parameter → module. Unknown → overview. */
    'coming_soon' => [
        'tickets' => 'tickets',
        'whatsapp' => 'channels',
        'system' => 'system',
        'ai-quality' => 'ai_review',
        'evals' => 'ai_review',
        'announcements' => 'announcements',
        'tutorials' => 'tutorials',
        'compliance' => 'compliance',
        'admins' => 'admins',
        'settings' => 'settings',
        'credits' => 'credits',
    ],

    /** Routes any platform admin may call (e.g. ending your own impersonation session). */
    'always_allowed' => [
        'admin.impersonation.stop',
    ],

    /*
    | Feature flags whose key starts with one of these are pricing flags: changing them needs
    | `approve` on `flags` (Super Admin), so Engineers keep "non-pricing" flag edit only (§6.2).
    */
    'pricing_flag_prefixes' => ['billing.', 'pricing.', 'plan.', 'plans.'],

    /*
    | role → module → level. Modules left out are `none`. Mirrors Figma 40:32259 cell by cell.
    | Support "edit" on impersonation = read-only sessions; write mode needs `approve` (Super Admin).
    */
    'matrix' => [
        'super_admin' => '*', // approve on every module

        'support' => [
            'overview' => 'view',
            'tenants' => 'view',
            'impersonation' => 'edit',
            'subscriptions' => 'view',
            'usage' => 'view',
            'channels' => 'edit',
            'webhooks' => 'view',
            'delivery' => 'edit',
            'announcements' => 'edit',
            'tickets' => 'edit',
            'system' => 'view',
            'compliance' => 'view',
        ],

        'billing' => [
            'overview' => 'view',
            'tenants' => 'view',
            'plans' => 'view',
            'subscriptions' => 'edit',
            'payments' => 'edit',
            'usage' => 'edit',
            'credits' => 'edit',
            'tickets' => 'view',
            'settings' => 'view',
        ],

        'ai_reviewer' => [
            'overview' => 'view',
            'usage' => 'view',
            'ai_review' => 'edit',
        ],

        'content_manager' => [
            'overview' => 'view',
            'announcements' => 'edit',
            'tutorials' => 'edit',
        ],

        'engineer' => [
            'overview' => 'view',
            'tenants' => 'view',
            'usage' => 'view',
            'channels' => 'edit',
            'webhooks' => 'edit',
            'delivery' => 'edit',
            'ai_review' => 'view',
            'flags' => 'edit',
            'tickets' => 'view',
            'system' => 'edit',
            'settings' => 'view',
        ],

        'auditor' => [
            'overview' => 'view',
            'compliance' => 'view',
            'audit' => 'view',
        ],
    ],
];
