import { Link, usePage } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    BarChart3,
    Bell,
    CircleAlert,
    CreditCard,
    Globe,
    Home,
    Languages,
    Palette,
    ShieldCheck,
    Store,
    Truck,
    UserRound,
} from 'lucide-react';
import type { PropsWithChildren } from 'react';
import { PageHeader } from '@/components/ui/page-header';
import { isNavActive } from '@/components/shell/nav-items';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { edit as editAppearance } from '@/routes/appearance';
import { edit as billingPaymentMethods } from '@/routes/billing/payment-methods';
import { index as courierSettings } from '@/routes/couriers';
import { edit as editProfile } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';
import {
    index as workspaceSettingsHome,
    usage as workspaceSettingsUsage,
} from '@/routes/workspace/settings';
import { edit as editWorkspaceBusiness } from '@/routes/workspace/settings/business';
import { edit as editWorkspaceData } from '@/routes/workspace/settings/data';
import { edit as editWorkspaceNotifications } from '@/routes/workspace/settings/notifications';
import { edit as editWorkspaceRegion } from '@/routes/workspace/settings/region';
import { edit as editWorkspaceGeneral } from '@/routes/workspace/settings/workspace';

export type SettingsNavItem = {
    key: string;
    labelKey: string;
    href: string;
    icon: LucideIcon;
    /** Group key from `settingsNavGroups` ('home' renders without a heading). */
    group?: 'home' | 'account' | 'workspace' | (string & {});
    /** Only active on the exact href (e.g. the settings home at /settings). */
    exact?: boolean;
    /** Extra path prefixes that mark this item active. */
    match?: string[];
    /** Only show for these workspace roles. */
    roles?: string[];
    /** Order inside the group (ascending; default keeps array order). */
    order?: number;
};

/** Settings nav groups, rendered in this order — appendable (labelKey null = no heading). */
export const settingsNavGroups: { key: string; labelKey: string | null }[] = [
    { key: 'home', labelKey: null },
    { key: 'account', labelKey: 'core.settings.groups.account' },
    { key: 'workspace', labelKey: 'core.settings.groups.workspace' },
    { key: 'security', labelKey: 'workspace.settings.nav.groups.security' },
];

/** Settings sub-navigation — appendable (the workspace domain adds workspace settings with group 'workspace'). */
export const settingsNavItems: SettingsNavItem[] = [
    {
        key: 'profile',
        labelKey: 'core.settings.profile',
        href: editProfile.url(),
        icon: UserRound,
        group: 'account',
    },
    {
        key: 'security',
        labelKey: 'core.settings.security',
        href: editSecurity.url(),
        icon: ShieldCheck,
        group: 'account',
    },
    {
        key: 'appearance',
        labelKey: 'core.settings.appearance',
        href: editAppearance.url(),
        icon: Palette,
        group: 'account',
    },
    // Workspace feature (Figma 15 Settings nav, 87:8142).
    {
        key: 'settings.home',
        labelKey: 'workspace.settings.nav.home',
        href: workspaceSettingsHome.url(),
        icon: Home,
        group: 'home',
        exact: true,
    },
    {
        key: 'settings.notifications',
        labelKey: 'workspace.settings.nav.notifications',
        href: editWorkspaceNotifications.url(),
        icon: Bell,
        group: 'account',
    },
    {
        key: 'settings.business',
        labelKey: 'workspace.settings.nav.business',
        href: editWorkspaceBusiness.url(),
        icon: Store,
        group: 'workspace',
    },
    {
        key: 'settings.workspace',
        labelKey: 'workspace.settings.nav.workspace',
        href: editWorkspaceGeneral.url(),
        icon: Globe,
        group: 'workspace',
    },
    {
        key: 'settings.region',
        labelKey: 'workspace.settings.nav.region',
        href: editWorkspaceRegion.url(),
        icon: Languages,
        group: 'workspace',
    },
    {
        key: 'settings.usage',
        labelKey: 'workspace.settings.nav.usage',
        href: workspaceSettingsUsage.url(),
        icon: BarChart3,
        group: 'workspace',
    },
    // Couriers feature (Figma 87:8631 Couriers & delivery).
    {
        key: 'settings.couriers',
        labelKey: 'couriers.nav',
        href: courierSettings.url(),
        icon: Truck,
        group: 'workspace',
    },
    // Billing feature (Figma 87:9615 Payment methods).
    {
        key: 'settings.payment_methods',
        labelKey: 'billing.payment_methods.nav',
        href: billingPaymentMethods.url(),
        icon: CreditCard,
        group: 'workspace',
        roles: ['owner', 'admin'],
    },
    {
        key: 'settings.data',
        labelKey: 'workspace.settings.nav.data_privacy',
        href: editWorkspaceData.url(),
        icon: CircleAlert,
        group: 'security',
    },
];

export type SettingsLayoutProps = PropsWithChildren<{
    /** Wide content column (Figma 15 Settings: 856px+ instead of 672). */
    settingsWide?: boolean;
    /** Hide the generic "Settings" page header (pages that render their own title). */
    settingsHideHeader?: boolean;
}>;

export default function SettingsLayout({
    children,
    settingsWide = false,
    settingsHideHeader = false,
}: SettingsLayoutProps) {
    const t = useT();
    const page = usePage();
    const path =
        new URL(page.url, 'http://x').pathname.replace(/\/+$/, '') || '/';
    const role = (page.props as { workspace?: { role?: string } | null })
        .workspace?.role;
    const groups = settingsNavGroups
        .map(({ key: g, labelKey }) => ({
            g,
            labelKey,
            items: settingsNavItems
                .map((item, index) => ({ item, index }))
                .filter(({ item }) => (item.group ?? 'workspace') === g)
                .filter(
                    ({ item }) =>
                        !item.roles || !role || item.roles.includes(role),
                )
                .sort(
                    (a, b) =>
                        (a.item.order ?? 999) - (b.item.order ?? 999) ||
                        a.index - b.index,
                )
                .map(({ item }) => item),
        }))
        .filter((x) => x.items.length);

    return (
        <>
            {settingsHideHeader ? null : (
                <PageHeader
                    title={t('core.settings.title')}
                    description={t('core.settings.description')}
                />
            )}
            <div className="flex flex-col gap-6 lg:flex-row lg:gap-8">
                <nav
                    aria-label={t('core.settings.title')}
                    className="scrollbar-none flex shrink-0 gap-1 overflow-x-auto lg:w-58 lg:flex-col"
                >
                    {groups.map(({ g, labelKey, items }) => (
                        <div key={g} className="flex gap-1 lg:flex-col">
                            {labelKey ? (
                                <p className="hidden px-3 pt-4 pb-1 text-overline text-tertiary text-overline-case lg:block">
                                    {t(labelKey)}
                                </p>
                            ) : null}
                            {items.map((item) => {
                                const active = item.exact
                                    ? path ===
                                      (new URL(
                                          item.href,
                                          'http://x',
                                      ).pathname.replace(/\/+$/, '') || '/')
                                    : isNavActive(item, path);
                                const Icon = item.icon;

                                return (
                                    <Link
                                        key={item.key}
                                        href={item.href}
                                        aria-current={
                                            active ? 'page' : undefined
                                        }
                                        className={cn(
                                            'flex h-9 shrink-0 items-center gap-2 rounded-md px-3 text-label-lg whitespace-nowrap transition-colors outline-none focus-visible:shadow-focus',
                                            active
                                                ? 'bg-brand-subtle text-brand-text'
                                                : 'text-secondary hover:bg-hover hover:text-primary',
                                        )}
                                    >
                                        <Icon className="size-4" aria-hidden />
                                        {t(item.labelKey)}
                                    </Link>
                                );
                            })}
                        </div>
                    ))}
                </nav>
                <div
                    className={cn(
                        'flex min-w-0 flex-1 flex-col gap-6',
                        !settingsWide && 'lg:max-w-2xl',
                    )}
                >
                    {children}
                </div>
            </div>
        </>
    );
}
