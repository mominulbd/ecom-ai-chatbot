import { Link, usePage } from '@inertiajs/react';
import { Menu, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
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
import { useAdminAccess } from '@/hooks/use-admin-access';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { BreadcrumbItem } from '@/types';

export type AdminLayoutProps = {
    children: React.ReactNode;
    breadcrumbs?: BreadcrumbItem[];
    /** Environment badge (Figma "PRODUCTION"). Defaults to the shared `admin_security.environment` (APP_ENV). */
    environment?: string;
    /** Footer build line, e.g. "v1.4.2 · build 2026-12-09". */
    build?: string;
    /** Right side status text. Defaults to the live admin session note ("2FA verified · session ends 22:41"). */
    sessionNote?: React.ReactNode;
};

/** Shared by EnsureAdminSecurity on every admin page (spec §6.1). */
type AdminSecurity = {
    environment: 'production' | 'staging' | 'local';
    two_factor: boolean;
    session_started_at: string;
    session_ends_at: string;
    session_hours: number;
};

const ENV_LABEL: Record<AdminSecurity['environment'], string> = {
    production: 'Production',
    staging: 'Staging',
    local: 'Local',
};

const ENV_TONE = {
    production: 'danger',
    staging: 'warning',
    local: 'info',
} as const;

function useAdminSecurity(): AdminSecurity | undefined {
    return usePage<{ admin_security?: AdminSecurity }>().props.admin_security;
}

/** Ticks every 30 s (and on tab focus) so the session note stays current. */
function useNow(intervalMs = 30_000): number {
    const [now, setNow] = React.useState(() => Date.now());

    React.useEffect(() => {
        const tick = () => setNow(Date.now());
        const id = window.setInterval(tick, intervalMs);
        document.addEventListener('visibilitychange', tick);

        return () => {
            window.clearInterval(id);
            document.removeEventListener('visibilitychange', tick);
        };
    }, [intervalMs]);

    return now;
}

function formatClock(date: Date): string {
    return date.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });
}

function formatLeft(ms: number): string {
    const minutes = Math.max(0, Math.ceil(ms / 60_000));
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;

    return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/**
 * Figma 33:518 "Session": shield + "2FA verified · session ends 22:41". In the last 15 minutes it turns amber
 * and counts down ("session ends in 12m"); at 0 the next request shows the "Session expired" page.
 */
function AdminSessionNote({ security }: { security: AdminSecurity }) {
    const now = useNow();
    const ends = new Date(security.session_ends_at);
    const left = ends.getTime() - now;
    const ending = left <= 15 * 60_000;
    const Icon = security.two_factor ? ShieldCheck : ShieldAlert;
    const prefix = security.two_factor ? '2FA verified' : '2FA not required';

    return (
        <span
            className={cn(
                'hidden items-center gap-1.5 text-caption xl:flex',
                ending ? 'text-warning-text' : 'text-secondary',
            )}
            title={`Admin session: ${formatLeft(left)} left (sessions last ${security.session_hours} h)`}
            role="status"
        >
            <Icon
                className={cn(
                    'size-3.5',
                    ending
                        ? 'text-warning'
                        : security.two_factor
                          ? 'text-success'
                          : 'text-tertiary',
                )}
                aria-hidden
            />
            <span className="tabular">
                {prefix} ·{' '}
                {left <= 0
                    ? 'session ended'
                    : ending
                      ? `session ends in ${formatLeft(left)}`
                      : `session ends ${formatClock(ends)}`}
            </span>
        </span>
    );
}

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
    environment: environmentProp,
    build,
    sessionNote,
}: AdminLayoutProps) {
    const security = useAdminSecurity();
    const envKey = security?.environment ?? 'production';
    const environment = environmentProp ?? ENV_LABEL[envKey];
    const envTone = environmentProp ? 'danger' : ENV_TONE[envKey];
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
                    <Badge
                        tone={envTone}
                        size="sm"
                        dot
                        className="uppercase"
                        title={`${environment} environment`}
                    >
                        {environment}
                    </Badge>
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
                                    className="size-3.5 text-success"
                                    aria-hidden
                                />
                                {sessionNote}
                            </span>
                        ) : security ? (
                            <AdminSessionNote security={security} />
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
    const { canOpenNav } = useAdminAccess();
    // Hide modules the admin's role cannot open (spec §6.2); drop sections left empty.
    const sections = adminNav
        .map((section) => ({
            ...section,
            items: section.items.filter((item) => canOpenNav(item.key)),
        }))
        .filter((section) => section.items.length > 0);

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
                {sections.map((section) => (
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
