import { Link, usePage } from '@inertiajs/react';
import { Menu, Search, ShieldCheck } from 'lucide-react';
import * as React from 'react';
import { Breadcrumbs } from '@/components/ui/breadcrumb';
import { IconButton } from '@/components/ui/icon-button';
import { Kbd } from '@/components/ui/kbd';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { adminNav } from '@/components/shell/admin-nav-items';
import {
    CommandPaletteProvider,
    useCommandPalette,
} from '@/components/shell/command-palette';
import { isNavActive } from '@/components/shell/nav-items';
import { NotificationsButton } from '@/components/shell/notifications-button';
import { UserMenu } from '@/components/shell/user-menu';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BreadcrumbItem } from '@/types';

export type AdminLayoutProps = {
    children: React.ReactNode;
    breadcrumbs?: BreadcrumbItem[];
    /** Environment badge (Figma "PRODUCTION"). */
    environment?: string;
    /** Footer build line, e.g. "v1.4.2 · build 2026-12-09". */
    build?: string;
    /** Right side status text, e.g. "2FA verified · session ends 22:41". */
    sessionNote?: React.ReactNode;
};

/**
 * Admin console layout — Figma 19 Admin Console (sidebar 33:448, top bar 33:518, Overview 33:14414).
 * English-only, dark sidebar with grouped Overline sections and counters, "ADMIN" pill; top bar with
 * environment pill, wide search, 2FA/session note, bell and user menu.
 */
export default function AdminLayout(props: AdminLayoutProps) {
    return (
        <CommandPaletteProvider>
            <AdminShell {...props} />
        </CommandPaletteProvider>
    );
}

function AdminShell({
    children,
    breadcrumbs = [],
    environment = 'Production',
    build,
    sessionNote,
}: AdminLayoutProps) {
    const [mobileOpen, setMobileOpen] = React.useState(false);
    const palette = useCommandPalette();

    return (
        <div className="flex min-h-dvh bg-canvas" lang="en">
            <aside className="sticky top-0 hidden h-dvh shrink-0 lg:block">
                <AdminSidebar environment={environment} build={build} />
            </aside>
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetContent
                    side="left"
                    width="sm"
                    className="w-64 border-0 p-0"
                    hideClose
                >
                    <SheetTitle className="sr-only">
                        Admin navigation
                    </SheetTitle>
                    <AdminSidebar
                        environment={environment}
                        build={build}
                        onNavigate={() => setMobileOpen(false)}
                    />
                </SheetContent>
            </Sheet>
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-default bg-surface px-4 lg:ps-6 lg:pe-6">
                    <IconButton
                        className="lg:hidden"
                        label="Open navigation"
                        icon={<Menu />}
                        onClick={() => setMobileOpen(true)}
                    />
                    <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-danger-subtle px-2 text-label-sm text-danger-text uppercase">
                        <span className="size-1.5 rounded-full bg-danger" />
                        {environment}
                    </span>
                    <button
                        type="button"
                        onClick={() => palette.setOpen(true)}
                        className="hidden h-8 w-full max-w-[440px] items-center gap-2 rounded-md border border-control bg-subtle ps-3 pe-1.5 text-start text-body-sm text-tertiary outline-none hover:border-control-hover focus-visible:shadow-focus md:flex"
                    >
                        <Search
                            className="size-4 shrink-0 text-secondary"
                            aria-hidden
                        />
                        <span className="min-w-0 flex-1 truncate">
                            Search tenants, owner phone, Page ID, WABA ID,
                            invoice…
                        </span>
                        <Kbd>⌘K</Kbd>
                    </button>
                    <div className="ms-auto flex items-center gap-3">
                        {sessionNote ? (
                            <span className="hidden items-center gap-1.5 text-caption text-secondary xl:flex">
                                <ShieldCheck
                                    className="size-4 text-success"
                                    aria-hidden
                                />
                                {sessionNote}
                            </span>
                        ) : null}
                        <NotificationsButton />
                        <UserMenu />
                    </div>
                </header>
                <main
                    id="content"
                    className="flex min-w-0 flex-1 flex-col gap-6 p-4 md:p-8"
                >
                    {breadcrumbs.length ? (
                        <Breadcrumbs items={breadcrumbs} />
                    ) : null}
                    {children}
                </main>
            </div>
        </div>
    );
}

function AdminSidebar({
    environment,
    build,
    onNavigate,
}: {
    environment: string;
    build?: string;
    onNavigate?: () => void;
}) {
    const page = usePage();
    const path = new URL(page.url, 'http://x').pathname;
    const counters = page.props.counters ?? {};

    return (
        <nav
            aria-label="Admin navigation"
            className="dark flex h-full w-64 flex-col border-e border-sidebar bg-sidebar text-primary [color-scheme:dark]"
        >
            <div className="flex items-center gap-2 px-4 pt-4 pb-3">
                <span className="flex size-7 items-center justify-center rounded-md bg-brand text-label text-on-brand">
                    E
                </span>
                <span className="text-[16px] leading-6 font-semibold text-primary">
                    Ecom AI Chat
                </span>
                <span className="inline-flex h-5 items-center gap-1 rounded-full bg-danger-subtle px-2 text-label-sm text-danger-text uppercase">
                    <span className="size-1.5 rounded-full bg-danger" />
                    Admin
                </span>
            </div>
            <div className="scrollbar-none flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pb-3">
                {adminNav.map((section) => (
                    <div key={section.key} className="flex flex-col gap-0.5">
                        <p className="px-3 pt-2 pb-1 text-overline text-sidebar-label uppercase">
                            {section.label}
                        </p>
                        {section.items.map((item) => {
                            const active =
                                item.href === '/admin'
                                    ? path === '/admin'
                                    : isNavActive(item, path);
                            const Icon = item.icon;
                            const count = item.counter
                                ? counters[item.counter]
                                : undefined;

                            return (
                                <Link
                                    key={item.key}
                                    href={item.href}
                                    onClick={onNavigate}
                                    aria-current={active ? 'page' : undefined}
                                    className={cn(
                                        'relative flex h-9 items-center gap-3 rounded-md px-3 transition-colors outline-none focus-visible:shadow-focus',
                                        active
                                            ? 'bg-nav-active text-nav-text-active'
                                            : 'text-secondary hover:bg-nav-hover hover:text-primary',
                                    )}
                                >
                                    {active ? (
                                        <span
                                            aria-hidden
                                            className="absolute start-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-e-full bg-nav-accent"
                                        />
                                    ) : null}
                                    <Icon
                                        className={cn(
                                            'size-5 shrink-0',
                                            active ? 'text-nav-accent' : '',
                                        )}
                                        aria-hidden
                                    />
                                    <span className="min-w-0 flex-1 truncate text-label-lg">
                                        {item.label}
                                    </span>
                                    {count ? (
                                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-nav-count px-2 text-label-sm text-secondary tabular">
                                            {formatNumber(count, 'en')}
                                        </span>
                                    ) : null}
                                </Link>
                            );
                        })}
                    </div>
                ))}
            </div>
            <div className="mx-3 border-t border-sidebar px-1 pt-3 pb-4">
                <p className="text-caption text-secondary">
                    {environment} environment
                </p>
                {build ? (
                    <p className="font-mono text-[12px] leading-4 text-tertiary">
                        {build}
                    </p>
                ) : null}
            </div>
        </nav>
    );
}
