import { Link, usePage } from '@inertiajs/react';
import {
    Bell,
    Check,
    ChevronRight,
    Home,
    LogOut,
    Menu,
    Search,
} from 'lucide-react';
import * as React from 'react';
import { Avatar } from '@/components/ui/avatar';
import { IconButton } from '@/components/ui/icon-button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useCommandPalette } from './command-palette';
import { LocaleSwitcher } from './locale-switcher';
import { Logo, WorkspaceMark } from './logo';
import { isNavActive, visibleNavItems } from './nav-items';
import type { NavItem } from './nav-items';
import { ThemeSwitcher } from './theme-switcher';
import { signOut } from './user-menu';
import { planCaption, switchWorkspace } from './workspace-switcher';

/** Mobile header — Figma 33:81963 "Mobile header": 65px, padding 12/16, 32px mark + name/plan, search icon button. */
export function MobileHeader() {
    const t = useT();
    const { workspace } = usePage().props;
    const palette = useCommandPalette();

    return (
        <header className="sticky top-0 z-30 flex h-[65px] shrink-0 items-center gap-3 border-b border-default bg-surface px-4 py-3 md:hidden">
            {workspace ? (
                <>
                    <WorkspaceMark
                        name={workspace.name}
                        logoUrl={workspace.logo_url}
                    />
                    <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-label-lg text-primary">
                            {workspace.name}
                        </span>
                        <span className="truncate text-caption text-secondary">
                            {planCaption(t, workspace)}
                        </span>
                    </div>
                </>
            ) : (
                <Logo className="flex-1" />
            )}
            <IconButton
                label={t('core.shell.search')}
                icon={<Search />}
                onClick={() => palette.setOpen(true)}
                tooltip={false}
            />
        </header>
    );
}

type Tab = {
    key: string;
    label: string;
    href?: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
    active: boolean;
    onClick?: () => void;
};

/**
 * Mobile Tab Bar — Figma 41:80021: 375×87, padding 8/8/24/8 (safe area), five 72px tabs (24px icon +
 * Caption label, gap 2). Order: first two `mobileTab` items, Home (centre), notifications, More.
 * Active = brand/primary-text; counts = danger badge sm.
 */
export function MobileTabBar() {
    const t = useT();
    const page = usePage();
    const { workspace, features, counters } = page.props;
    const path = new URL(page.url, 'http://x').pathname;
    const [moreOpen, setMoreOpen] = React.useState(false);
    const items = visibleNavItems({ role: workspace?.role ?? null, features });
    const pinned = items
        .filter((i) => i.mobileTab)
        .sort((a, b) => (a.mobileTab ?? 0) - (b.mobileTab ?? 0))
        .slice(0, 2);
    const home = items.find((i) => i.key === 'home');
    const pinnedActive = [...pinned, ...(home ? [home] : [])].some((i) =>
        isNavActive(i, path),
    );

    const tabs: Tab[] = [
        ...pinned.map((i) => ({
            key: i.key,
            label: t(i.labelKey),
            href: i.href,
            icon: i.icon,
            count: i.counter ? counters?.[i.counter] : undefined,
            active: isNavActive(i, path),
        })),
        {
            key: 'home',
            label: t('core.nav.home'),
            href: home?.href ?? '/dashboard',
            icon: Home,
            active: home ? isNavActive(home, path) : false,
        },
        {
            key: 'notifications',
            label: t('core.nav.notifications'),
            href: '/notifications',
            icon: Bell,
            count: counters?.notifications,
            active: path.startsWith('/notifications'),
        },
        {
            key: 'more',
            label: t('core.nav.more'),
            icon: Menu,
            active:
                moreOpen ||
                (!pinnedActive && !path.startsWith('/notifications')),
            onClick: () => setMoreOpen(true),
        },
    ];

    return (
        <>
            <nav
                aria-label={t('core.nav.main_navigation')}
                className="fixed inset-x-0 bottom-0 z-30 flex items-stretch justify-between border-t border-default bg-surface px-2 pt-2 pb-[max(24px,env(safe-area-inset-bottom))] md:hidden"
            >
                {tabs.map((tab) => {
                    const Icon = tab.icon;
                    const inner = (
                        <>
                            <span className="relative flex size-6 items-center justify-center">
                                <Icon className="size-6" />
                                {tab.count ? (
                                    <span className="absolute -end-3 -top-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger-subtle px-1.5 text-label-sm text-danger-text tabular ring-2 ring-surface">
                                        {formatNumber(Math.min(tab.count, 99))}
                                    </span>
                                ) : null}
                            </span>
                            <span className="truncate text-caption">
                                {tab.label}
                            </span>
                        </>
                    );
                    const cls = cn(
                        'flex w-[72px] min-w-0 flex-col items-center gap-0.5 rounded-md py-1 outline-none focus-visible:shadow-focus',
                        tab.active ? 'text-brand-text' : 'text-secondary',
                    );

                    return tab.href ? (
                        <Link
                            key={tab.key}
                            href={tab.href}
                            className={cls}
                            aria-current={tab.active ? 'page' : undefined}
                        >
                            {inner}
                        </Link>
                    ) : (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={tab.onClick}
                            className={cls}
                            aria-haspopup="dialog"
                            aria-expanded={moreOpen}
                        >
                            {inner}
                        </button>
                    );
                })}
            </nav>
            <MobileMoreSheet
                open={moreOpen}
                onOpenChange={setMoreOpen}
                exclude={[...pinned.map((p) => p.key), 'home']}
            />
        </>
    );
}

/** Mobile "More" menu — Figma 34:129609: profile header, "দোকান" and "অ্যাপ" groups, language, theme, sign out. */
export function MobileMoreSheet({
    open,
    onOpenChange,
    exclude,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    exclude: string[];
}) {
    const t = useT();
    const page = usePage();
    const { auth, workspace, workspaces, features } = page.props;
    const path = new URL(page.url, 'http://x').pathname;
    const items = visibleNavItems({
        role: workspace?.role ?? null,
        features,
    }).filter((i) => !exclude.includes(i.key));
    const shop = items.filter((i) => (i.mobileGroup ?? 'shop') === 'shop');
    const app = items.filter((i) => i.mobileGroup === 'app');
    const close = () => onOpenChange(false);

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent
                side="bottom"
                closeLabel={t('core.common.close')}
                className="max-h-[92dvh] gap-0 overflow-y-auto pb-[max(16px,env(safe-area-inset-bottom))]"
            >
                <div className="flex h-14 shrink-0 items-center border-b border-default ps-4 pe-14">
                    <SheetTitle className="text-h4">
                        {t('core.nav.more')}
                    </SheetTitle>
                </div>
                <div className="flex flex-col gap-4 p-4">
                    {auth.user ? (
                        <div className="flex items-center gap-3 rounded-lg border border-default p-3">
                            <Avatar
                                name={auth.user.name}
                                src={auth.user.avatar_url}
                                size="lg"
                                status="online"
                            />
                            <div className="flex min-w-0 flex-col">
                                <span className="truncate text-label-lg text-primary">
                                    {auth.user.name}
                                </span>
                                <span className="truncate text-caption text-tertiary">
                                    {[
                                        workspace?.role
                                            ? t(`core.roles.${workspace.role}`)
                                            : null,
                                        workspace?.name,
                                    ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </span>
                            </div>
                        </div>
                    ) : null}
                    {workspaces.length > 1 ? (
                        <section className="flex flex-col gap-1">
                            <h3 className="px-1 text-overline text-tertiary text-overline-case">
                                {t('core.shell.your_workspaces')}
                            </h3>
                            <ul className="overflow-hidden rounded-lg border border-default">
                                {workspaces.map((ws) => (
                                    <li
                                        key={ws.id}
                                        className="border-b border-default last:border-0"
                                    >
                                        <button
                                            type="button"
                                            onClick={() => {
                                                close();

                                                if (ws.id !== workspace?.id) {
                                                    switchWorkspace(ws.id);
                                                }
                                            }}
                                            className={cn(
                                                'flex h-14 w-full items-center gap-3 px-3 text-start outline-none hover:bg-hover focus-visible:bg-hover',
                                                ws.id === workspace?.id &&
                                                    'bg-brand-subtle',
                                            )}
                                        >
                                            <WorkspaceMark
                                                name={ws.name}
                                                logoUrl={ws.logo_url}
                                            />
                                            <span className="flex min-w-0 flex-1 flex-col">
                                                <span className="truncate text-label-lg text-primary">
                                                    {ws.name}
                                                </span>
                                                <span className="truncate text-caption text-secondary">
                                                    {planCaption(t, ws, true)}
                                                </span>
                                            </span>
                                            {ws.id === workspace?.id ? (
                                                <Check
                                                    className="size-4 text-brand"
                                                    aria-hidden
                                                />
                                            ) : null}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ) : null}
                    <MoreGroup
                        title={t('core.nav.sections.shop')}
                        items={shop}
                        path={path}
                        onNavigate={close}
                    />
                    <MoreGroup
                        title={t('core.nav.sections.app')}
                        items={app}
                        path={path}
                        onNavigate={close}
                    />
                    <div className="flex flex-col gap-3 rounded-lg border border-default p-3">
                        <div className="flex items-center justify-between gap-3">
                            <span className="text-body text-primary">
                                {t('core.shell.language')}
                            </span>
                            <LocaleSwitcher />
                        </div>
                        <div className="flex items-center justify-between gap-3">
                            <span className="text-body text-primary">
                                {t('core.shell.theme')}
                            </span>
                            <ThemeSwitcher />
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            close();
                            signOut();
                        }}
                        className="flex h-11 items-center gap-3 rounded-md px-3 text-label-lg text-danger-text outline-none hover:bg-danger-subtle focus-visible:shadow-focus"
                    >
                        <LogOut className="size-5" aria-hidden />
                        {t('core.shell.sign_out')}
                    </button>
                </div>
            </SheetContent>
        </Sheet>
    );
}

function MoreGroup({
    title,
    items,
    path,
    onNavigate,
}: {
    title: string;
    items: NavItem[];
    path: string;
    onNavigate: () => void;
}) {
    const t = useT();

    if (!items.length) {
        return null;
    }

    return (
        <section className="flex flex-col gap-1">
            <h3 className="px-1 text-overline text-tertiary text-overline-case">
                {title}
            </h3>
            <ul className="overflow-hidden rounded-lg border border-default">
                {items.map((item) => {
                    const Icon = item.icon;
                    const active = isNavActive(item, path);

                    return (
                        <li
                            key={item.key}
                            className="border-b border-default last:border-0"
                        >
                            <Link
                                href={item.href}
                                onClick={onNavigate}
                                aria-current={active ? 'page' : undefined}
                                className={cn(
                                    'flex h-12 items-center gap-3 px-3 outline-none hover:bg-hover focus-visible:bg-hover',
                                    active && 'bg-brand-subtle',
                                )}
                            >
                                <Icon
                                    className={cn(
                                        'size-5',
                                        active
                                            ? 'text-brand-text'
                                            : 'text-secondary',
                                    )}
                                    aria-hidden
                                />
                                <span
                                    className={cn(
                                        'flex-1 text-label-lg',
                                        active
                                            ? 'text-brand-text'
                                            : 'text-primary',
                                    )}
                                >
                                    {t(item.labelKey)}
                                </span>
                                <ChevronRight
                                    className="size-4 text-tertiary rtl:rotate-180"
                                    aria-hidden
                                />
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
