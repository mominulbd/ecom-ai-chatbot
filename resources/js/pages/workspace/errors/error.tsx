import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    Clock,
    Inbox,
    LifeBuoy,
    Search,
    ShieldAlert,
    ShoppingBag,
    SlidersHorizontal,
    Timer,
    Video,
} from 'lucide-react';
import type * as React from 'react';
import { Logo } from '@/components/shell';
import { Button } from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { dashboard, home } from '@/routes';
import type { SharedProps } from '@/types';

type Status = 403 | 404 | 429 | 500 | 503;

type Props = {
    status: Status;
    support_email?: string;
};

const ICONS: Record<Status, React.ComponentType<{ className?: string }>> = {
    403: ShieldAlert,
    404: Search,
    429: Timer,
    500: AlertTriangle,
    503: SlidersHorizontal,
};

/**
 * Generic error page — Figma 17 Flow C (403 34:133937, 404 34:134244, 500 34:134576, maintenance 34:134638).
 * Rendered by ErrorPageController::respond for browser GETs. It stands alone (logo header, no app shell), because
 * it can render before the session / workspace middleware ran (e.g. an unknown URL).
 */
export default function ErrorPage({
    status,
    support_email = 'support@ecomaichat.com',
}: Props) {
    const t = useT();
    const locale = useLocale();
    const page = usePage<Partial<SharedProps>>();
    const signedIn = Boolean(page.props.auth?.user);
    const known: Status = status in ICONS ? status : 500;
    const Icon = ICONS[known];
    const k = (key: string) => t(`workspace.errors.${known}.${key}`);
    const homeHref = signedIn ? dashboard.url() : home.url();

    return (
        <div className="flex min-h-svh flex-col bg-canvas text-primary">
            <Head title={k('title')} />
            <header className="px-4 py-4 sm:px-8">
                <Link
                    href={home.url()}
                    aria-label={t('workspace.errors.brand_home')}
                    className="inline-flex rounded-md"
                >
                    <Logo />
                </Link>
            </header>

            <main className="flex flex-1 flex-col items-center justify-center px-4 pb-20">
                <div className="flex w-full max-w-[560px] flex-col items-center gap-4 text-center">
                    <div className="relative mb-2 flex size-[140px] items-center justify-center rounded-full bg-brand-subtle">
                        <span className="flex size-[88px] items-center justify-center rounded-full bg-surface text-brand-text shadow-sm">
                            <Icon className="size-8" aria-hidden />
                        </span>
                        {known === 503 ? null : (
                            <span className="absolute top-1 -right-3 rounded-full border border-subtle bg-surface px-2.5 py-0.5 font-mono text-caption text-secondary shadow-xs">
                                {known}
                            </span>
                        )}
                    </div>
                    <h1 className="text-h2 text-primary">{k('title')}</h1>
                    <p className="text-body-lg text-secondary">
                        {k('description')}
                    </p>

                    <div className="mt-2 flex flex-wrap justify-center gap-3">
                        {known === 500 || known === 429 ? (
                            <Button onClick={() => router.reload()}>
                                {t('workspace.errors.retry')}
                            </Button>
                        ) : known === 503 ? (
                            <Button onClick={() => window.location.reload()}>
                                {k('refresh')}
                            </Button>
                        ) : (
                            <Button asChild>
                                <Link href={homeHref}>
                                    <ArrowLeft aria-hidden />
                                    {known === 403 && signedIn
                                        ? k('action')
                                        : t('workspace.errors.go_home')}
                                </Link>
                            </Button>
                        )}
                        {known === 404 || known === 403 ? (
                            <Button
                                variant="secondary"
                                onClick={() => window.history.back()}
                            >
                                {t('workspace.errors.go_back')}
                            </Button>
                        ) : (
                            <Button asChild variant="secondary">
                                <a href={`mailto:${support_email}`}>
                                    {t('workspace.errors.contact')}
                                </a>
                            </Button>
                        )}
                    </div>

                    {known === 500 ? (
                        <div className="mt-4 flex w-full items-start gap-3 rounded-lg bg-success-subtle p-4 text-start">
                            <CheckCircle2
                                className="mt-0.5 size-5 shrink-0 text-success-text"
                                aria-hidden
                            />
                            <div className="flex flex-col gap-0.5">
                                <p className="text-label-lg text-success-text">
                                    {k('safe_title')}
                                </p>
                                <p className="text-body-sm text-success-text">
                                    {k('safe_body')}
                                </p>
                            </div>
                        </div>
                    ) : null}

                    {known === 503 ? <MaintenanceList /> : null}

                    {known === 500 ? (
                        <p className="rounded-md bg-subtle px-2.5 py-1 font-mono text-caption text-secondary">
                            {formatDateTime(new Date().toISOString(), locale)}
                        </p>
                    ) : null}

                    {(known === 404 || known === 403) && signedIn ? (
                        <QuickLinks email={support_email} />
                    ) : null}
                </div>
            </main>
        </div>
    );
}

function MaintenanceList() {
    const t = useT();
    const rows = [
        { key: 'ai', ok: true },
        { key: 'orders', ok: true },
        { key: 'dashboard', ok: false },
    ] as const;

    return (
        <ul className="mt-4 flex w-full flex-col gap-2.5 rounded-lg border border-subtle bg-surface p-4 text-start">
            {rows.map(({ ok, key }) => (
                <li
                    key={key}
                    className="flex items-center gap-2 text-body-sm text-primary"
                >
                    {ok ? (
                        <CheckCircle2
                            className="size-4 shrink-0 text-success"
                            aria-hidden
                        />
                    ) : (
                        <Clock
                            className="size-4 shrink-0 text-warning"
                            aria-hidden
                        />
                    )}
                    {t(`workspace.errors.503.items.${key}`)}
                </li>
            ))}
        </ul>
    );
}

function QuickLinks({ email }: { email: string }) {
    const t = useT();
    const links = [
        { key: 'inbox', href: '/inbox', icon: Inbox },
        { key: 'orders', href: '/orders', icon: ShoppingBag },
        { key: 'tutorials', href: '/tutorials', icon: Video },
        { key: 'support', href: `mailto:${email}`, icon: LifeBuoy },
    ] as const;

    return (
        <nav
            aria-label={t('workspace.errors.quick_links')}
            className="mt-6 grid w-full grid-cols-2 gap-4 sm:w-[600px] sm:grid-cols-4"
        >
            {links.map(({ key, href, icon: LinkIcon }) => {
                const inner = (
                    <>
                        <span className="flex size-8 items-center justify-center rounded-md bg-brand-subtle text-brand-text">
                            <LinkIcon className="size-4" aria-hidden />
                        </span>
                        <span className="text-label-lg text-primary">
                            {t(`workspace.errors.links.${key}.title`)}
                        </span>
                        <span className="text-caption text-secondary">
                            {t(`workspace.errors.links.${key}.body`)}
                        </span>
                    </>
                );
                const cls = cn(
                    'flex flex-col items-start gap-2 rounded-lg border border-subtle bg-surface p-4 text-start transition-colors hover:border-default',
                );

                return href.startsWith('mailto:') ? (
                    <a key={key} href={href} className={cls}>
                        {inner}
                    </a>
                ) : (
                    <Link key={key} href={href} className={cls}>
                        {inner}
                    </Link>
                );
            })}
        </nav>
    );
}
