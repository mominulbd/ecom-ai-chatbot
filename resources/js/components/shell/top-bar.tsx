import { PanelLeft, Search } from 'lucide-react';
import { Breadcrumbs } from '@/components/ui/breadcrumb';
import { IconButton } from '@/components/ui/icon-button';
import { Kbd } from '@/components/ui/kbd';
import { useT } from '@/i18n';
import type { BreadcrumbItem } from '@/types';
import { useCommandPalette } from './command-palette';
import { LocaleSwitcher } from './locale-switcher';
import { NotificationsBell } from '@/components/workspace/notifications/notifications-bell';
import { useSidebar } from './sidebar-state';
import { UsageChip } from './usage-chip';
import { UserMenu } from './user-menu';

/**
 * App Top Bar — Figma 41:79949: 64px, padding 12/24/12/16, bg/surface, bottom border/default.
 * Left (gap 12): sidebar toggle (ghost md) + breadcrumb. Right (gap 12): Search sm 260 (opens ⌘K),
 * Usage Chip, Language Switch, bell, user menu.
 */
export function TopBar({
    breadcrumbs = [],
    actions,
}: {
    breadcrumbs?: BreadcrumbItem[];
    actions?: React.ReactNode;
}) {
    const t = useT();
    const { toggle, open } = useSidebar();
    const palette = useCommandPalette();

    return (
        <header className="sticky top-0 z-30 hidden h-16 shrink-0 items-center gap-3 border-b border-default bg-surface py-3 ps-4 pe-6 md:flex">
            <IconButton
                label={
                    open
                        ? t('core.shell.collapse_sidebar')
                        : t('core.shell.expand_sidebar')
                }
                icon={<PanelLeft className="rtl:-scale-x-100" />}
                onClick={toggle}
                aria-expanded={open}
            />
            <Breadcrumbs
                items={breadcrumbs}
                label={t('core.shell.breadcrumb')}
                className="flex-1"
            />
            <div className="ms-auto flex items-center gap-3">
                {actions}
                <button
                    type="button"
                    onClick={() => palette.setOpen(true)}
                    className="hidden h-8 w-[260px] items-center gap-2 rounded-md border border-control bg-subtle ps-3 pe-1.5 text-start text-body-sm text-tertiary transition-colors outline-none hover:border-control-hover focus-visible:shadow-focus lg:flex"
                >
                    <Search
                        className="size-4 shrink-0 text-secondary"
                        aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate">
                        {t('core.shell.search_placeholder')}
                    </span>
                    <Kbd>⌘K</Kbd>
                </button>
                <IconButton
                    className="lg:hidden"
                    label={t('core.shell.search')}
                    icon={<Search />}
                    onClick={() => palette.setOpen(true)}
                />
                <UsageChip className="hidden xl:flex" />
                <LocaleSwitcher />
                <NotificationsBell />
                <UserMenu />
            </div>
        </header>
    );
}
