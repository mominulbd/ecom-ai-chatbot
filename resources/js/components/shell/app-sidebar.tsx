import { Link, usePage } from '@inertiajs/react';
import { ChevronDown } from 'lucide-react';
import * as React from 'react';
import { SidebarPlanCard } from '@/components/billing/sidebar-plan-card';
import { Tooltip } from '@/components/ui/tooltip';
import { useT } from '@/i18n';
import type { TFunction } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { isNavActive, SECTION_ORDER, visibleNavItems } from './nav-items';
import type { NavItem } from './nav-items';
import { WorkspaceSwitcher } from './workspace-switcher';

/**
 * App Sidebar — Figma 41:79961 / screens 34:120897 (expanded) and 34:121149 (collapsed).
 * Always dark (`.dark` subtree on sidebar/bg ink-950). Expanded 256px, padding 16/12/16/12, gap 4;
 * collapsed 72px with 40×40 items. Nav Item 36px, padding 0 12, gap 12, radius 8, 20px icon, Label/Large.
 */
export function AppSidebar({
    collapsed = false,
    onNavigate,
    className,
}: {
    collapsed?: boolean;
    onNavigate?: () => void;
    className?: string;
}) {
    const t = useT();
    const page = usePage();
    const { workspace, features, counters } = page.props;
    const path = new URL(page.url, 'http://x').pathname;
    const ctx = { role: workspace?.role ?? null, features };
    const footer = visibleNavItems(ctx, 'footer');

    return (
        <nav
            aria-label={t('core.nav.main_navigation')}
            className={cn(
                'dark flex h-full flex-col gap-1 border-e border-sidebar bg-sidebar text-primary [color-scheme:dark]',
                collapsed
                    ? 'w-[72px] items-center px-3 py-4'
                    : 'w-64 px-3 py-4',
                className,
            )}
        >
            <WorkspaceSwitcher collapsed={collapsed} />
            <div className="h-3 shrink-0" />
            <div
                className={cn(
                    'scrollbar-none flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto',
                    collapsed && 'items-center',
                )}
            >
                {SECTION_ORDER.map((section, i) => {
                    const items = visibleNavItems(ctx, section);

                    if (!items.length) {
                        return null;
                    }

                    return (
                        <React.Fragment key={section}>
                            {i > 0 && collapsed ? (
                                <div
                                    className="my-1 h-px w-8 shrink-0 bg-[var(--sidebar-border)]"
                                    aria-hidden
                                />
                            ) : null}
                            {items.map((item) => (
                                <SidebarNavItem
                                    key={item.key}
                                    item={item}
                                    path={path}
                                    collapsed={collapsed}
                                    t={t}
                                    count={
                                        item.counter
                                            ? counters?.[item.counter]
                                            : undefined
                                    }
                                    onNavigate={onNavigate}
                                />
                            ))}
                        </React.Fragment>
                    );
                })}
            </div>
            <div
                className={cn(
                    'flex flex-col gap-1 pt-2',
                    collapsed && 'items-center',
                )}
            >
                {/* Billing feature: plan + AI usage card (renders only with the `usage` shared prop). */}
                <SidebarPlanCard
                    collapsed={collapsed}
                    onNavigate={onNavigate}
                />
                {footer.map((item) => (
                    <SidebarNavItem
                        key={item.key}
                        item={item}
                        path={path}
                        collapsed={collapsed}
                        t={t}
                        onNavigate={onNavigate}
                    />
                ))}
            </div>
        </nav>
    );
}

function SidebarNavItem({
    item,
    path,
    collapsed,
    t,
    count,
    onNavigate,
}: {
    item: NavItem;
    path: string;
    collapsed: boolean;
    t: TFunction;
    count?: number;
    onNavigate?: () => void;
}) {
    const active = isNavActive(item, path);
    const [expanded, setExpanded] = React.useState(active);
    const Icon = item.icon;
    const label = t(item.labelKey);
    const hasChildren = Boolean(item.children?.length) && !collapsed;

    React.useEffect(() => {
        if (active) {
            setExpanded(true);
        }
    }, [active]);

    const showCount = typeof count === 'number' && count > 0;

    const link = (
        <Link
            href={item.href}
            prefetch
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(
                'group relative flex shrink-0 items-center rounded-md transition-colors outline-none focus-visible:shadow-focus',
                collapsed
                    ? 'size-10 justify-center'
                    : cn('h-9 w-full gap-3 px-3', hasChildren && 'pe-9'),
                active
                    ? 'bg-nav-active text-nav-text-active'
                    : 'text-secondary hover:bg-nav-hover hover:text-primary',
            )}
        >
            {active && !collapsed ? (
                <span
                    aria-hidden
                    className="absolute start-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-e-full bg-nav-accent"
                />
            ) : null}
            <Icon
                className={cn(
                    'size-5 shrink-0',
                    active
                        ? 'text-nav-accent'
                        : 'text-secondary group-hover:text-primary',
                )}
                aria-hidden
            />
            {collapsed ? (
                <>
                    <span className="sr-only">{label}</span>
                    {showCount ? (
                        <span
                            aria-hidden
                            className="absolute end-1.5 top-1.5 size-2 rounded-full bg-brand ring-2 ring-sidebar"
                        />
                    ) : null}
                </>
            ) : (
                <>
                    <span className="min-w-0 flex-1 truncate text-label-lg">
                        {label}
                    </span>
                    {showCount ? (
                        <span
                            className={cn(
                                'inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-2 text-label-sm tabular',
                                active
                                    ? 'bg-brand text-on-brand'
                                    : 'bg-nav-count text-secondary',
                            )}
                        >
                            {formatNumber(count)}
                        </span>
                    ) : null}
                </>
            )}
        </Link>
    );

    return (
        <>
            {collapsed ? (
                <Tooltip
                    content={
                        showCount ? `${label} · ${formatNumber(count)}` : label
                    }
                    side="right"
                >
                    {link}
                </Tooltip>
            ) : hasChildren ? (
                <div className="relative w-full">
                    {link}
                    <button
                        type="button"
                        aria-label={label}
                        aria-expanded={expanded}
                        onClick={() => setExpanded((v) => !v)}
                        className="absolute end-1.5 top-1.5 flex size-6 items-center justify-center rounded-sm text-tertiary outline-none hover:bg-nav-hover hover:text-primary focus-visible:shadow-focus"
                    >
                        <ChevronDown
                            className={cn(
                                'size-4 transition-transform',
                                !expanded && '-rotate-90 rtl:rotate-90',
                            )}
                        />
                    </button>
                </div>
            ) : (
                link
            )}
            {hasChildren && expanded ? (
                <ul className="flex flex-col gap-0.5 ps-8">
                    {item.children!.map((child) => {
                        const childActive = isNavActive(child, path);

                        return (
                            <li key={child.key}>
                                <Link
                                    href={child.href}
                                    prefetch
                                    onClick={onNavigate}
                                    aria-current={
                                        childActive ? 'page' : undefined
                                    }
                                    className={cn(
                                        'flex h-8 items-center gap-2 rounded-md px-3 text-label transition-colors outline-none focus-visible:shadow-focus',
                                        childActive
                                            ? 'bg-nav-active text-nav-text-active'
                                            : 'text-secondary hover:bg-nav-hover hover:text-primary',
                                    )}
                                >
                                    <span className="truncate">
                                        {t(child.labelKey)}
                                    </span>
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            ) : null}
        </>
    );
}
