import { Link, router, usePage } from '@inertiajs/react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import type { BadgeTone } from '@/components/ui/badge';
import { translateKey, useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
    index as billingIndex,
    ledger,
    plans,
    topUp,
    whatsappFees,
} from '@/routes/billing';
import { index as invoicesIndexRoute } from '@/routes/billing/invoices';
import { index as settingsHome } from '@/routes/workspace/settings';
import type { PaymentStatus, SubscriptionStatus } from './types';

export const BRAND_LOGOS: Record<string, string> = {
    bkash: '/images/brands/bkash.svg',
    nagad: '/images/brands/nagad.svg',
    rocket: '/images/brands/rocket.svg',
    card: '/images/brands/sslcommerz.svg',
    sslcommerz: '/images/brands/sslcommerz.svg',
};

const TABS = [
    {
        key: 'overview',
        href: () => billingIndex.url(),
        match: (p: string) => p === '/billing',
    },
    {
        key: 'plans',
        href: () => plans.url(),
        match: (p: string) => p.startsWith('/billing/plans'),
    },
    {
        key: 'topup',
        href: () => topUp.url(),
        match: (p: string) =>
            p.startsWith('/billing/top-up') ||
            p.startsWith('/billing/checkout') ||
            p.startsWith('/billing/payments'),
    },
    {
        key: 'ledger',
        href: () => ledger.url(),
        match: (p: string) => p.startsWith('/billing/ledger'),
    },
    {
        key: 'invoices',
        href: () => invoicesIndexRoute.url(),
        match: (p: string) => p.startsWith('/billing/invoices'),
    },
    {
        key: 'whatsapp',
        href: () => whatsappFees.url(),
        match: (p: string) => p.startsWith('/billing/whatsapp-fees'),
    },
] as const;

/** Billing sub-navigation (Figma 33:31089 tab row: underline tabs, Label/Large, active brand + 2px bar). */
export function BillingTabs({ className }: { className?: string }) {
    const t = useT();
    const path = new URL(usePage().url, 'http://x').pathname.replace(
        /\/+$/,
        '',
    );

    return (
        <nav
            aria-label={t('billing.nav')}
            className={cn(
                '-mx-1 scrollbar-none overflow-x-auto px-1',
                className,
            )}
        >
            <ul className="flex min-w-max gap-6 border-b border-default">
                {TABS.map((tab) => {
                    const active = tab.match(path);

                    return (
                        <li key={tab.key}>
                            <Link
                                href={tab.href()}
                                prefetch
                                aria-current={active ? 'page' : undefined}
                                className={cn(
                                    'relative inline-flex h-10 items-center text-label-lg whitespace-nowrap transition-colors',
                                    active
                                        ? 'text-brand-text'
                                        : 'text-secondary hover:text-primary',
                                )}
                            >
                                {t(`billing.tabs.${tab.key}`)}
                                {active ? (
                                    <span
                                        className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-brand"
                                        aria-hidden
                                    />
                                ) : null}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}

const SUB_TONE: Record<SubscriptionStatus, BadgeTone> = {
    trialing: 'info',
    active: 'success',
    grace: 'warning',
    expired: 'danger',
    free: 'neutral',
};

export function SubscriptionBadge({ status }: { status: SubscriptionStatus }) {
    const t = useT();

    return (
        <Badge tone={SUB_TONE[status]} dot size="sm">
            {t(`billing.status.${status}`)}
        </Badge>
    );
}

const PAY_TONE: Record<PaymentStatus | 'refunded', BadgeTone> = {
    pending: 'warning',
    pending_verification: 'warning',
    paid: 'success',
    failed: 'danger',
    cancelled: 'neutral',
    refunded: 'info',
};

export function PaymentStatusBadge({
    status,
}: {
    status: PaymentStatus | 'refunded';
}) {
    const t = useT();

    return (
        <Badge tone={PAY_TONE[status]} dot size="sm">
            {t(`billing.payment_status.${status}`)}
        </Badge>
    );
}

/** Square brand tile used in method lists (bKash / Nagad / Rocket / SSLCommerz logos, text fallback). */
export function MethodLogo({
    method,
    className,
}: {
    method: string | null | undefined;
    className?: string;
}) {
    const src = method ? BRAND_LOGOS[method] : undefined;

    return (
        <span
            className={cn(
                'flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-default bg-white',
                className,
            )}
        >
            {src ? (
                <img src={src} alt="" className="size-7 object-contain" />
            ) : (
                <span className="text-label-sm text-secondary">
                    {(method ?? '—').slice(0, 2).toUpperCase()}
                </span>
            )}
        </span>
    );
}

/** Caption label / Label-Large value / caption sub (Figma current-plan info column). */
export function InfoColumn({
    label,
    value,
    sub,
}: {
    label: React.ReactNode;
    value: React.ReactNode;
    sub?: React.ReactNode;
}) {
    return (
        <div className="flex min-w-0 flex-col gap-1">
            <span className="text-caption text-secondary">{label}</span>
            <span className="truncate text-label-lg text-primary tabular">
                {value}
            </span>
            {sub ? (
                <span className="truncate text-caption text-secondary">
                    {sub}
                </span>
            ) : null}
        </div>
    );
}

/** Small stat tile used on ledger / invoices (Figma: border/default card, label, H3 value, caption). */
export function StatTile({
    label,
    value,
    note,
    tone,
}: {
    label: React.ReactNode;
    value: React.ReactNode;
    note?: React.ReactNode;
    tone?: 'success' | 'danger' | 'ai';
}) {
    return (
        <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-default bg-surface p-4 shadow-xs">
            <span className="text-label text-secondary">{label}</span>
            <span
                className={cn(
                    'text-h3 tabular',
                    tone === 'success'
                        ? 'text-success-text'
                        : tone === 'danger'
                          ? 'text-danger-text'
                          : tone === 'ai'
                            ? 'text-accent-text'
                            : 'text-primary',
                )}
            >
                {value}
            </span>
            {note ? (
                <span className="text-caption text-secondary">{note}</span>
            ) : null}
        </div>
    );
}

/** AppLayout props for billing pages: Settings › Billing › <page>. */
export function billingLayout(pageKey?: string) {
    return () => ({
        breadcrumbs: [
            {
                label: translateKey('core.nav.settings'),
                href: settingsHome.url(),
            },
            pageKey
                ? {
                      label: translateKey('billing.nav'),
                      href: billingIndex.url(),
                  }
                : { label: translateKey('billing.nav') },
            ...(pageKey ? [{ label: translateKey(pageKey) }] : []),
        ],
    });
}

/** Filter chip (Figma ledger/invoice filter row): 32px pill, count suffix, active = brand border + subtle fill. */
export function FilterChip({
    active,
    label,
    count,
    onClick,
}: {
    active: boolean;
    label: React.ReactNode;
    count?: number;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-label-sm whitespace-nowrap transition-colors',
                active
                    ? 'border-brand bg-brand-subtle text-brand-text'
                    : 'border-default bg-surface text-secondary hover:bg-hover',
            )}
        >
            {label}
            {count !== undefined ? (
                <span className="tabular">{localizeCount(count)}</span>
            ) : null}
        </button>
    );
}

function localizeCount(n: number) {
    return formatNumber(n);
}

/** Replace one query param and reload (resets the page). */
export function setQuery(
    key: string,
    value: string | number | null | undefined,
    only?: string[],
) {
    const url = new URL(window.location.href);

    if (value === null || value === undefined || value === '') {
        url.searchParams.delete(key);
    } else {
        url.searchParams.set(key, String(value));
    }

    if (key !== 'page') {
        url.searchParams.delete('page');
    }

    router.get(
        url.pathname + url.search,
        {},
        { preserveScroll: true, preserveState: true, only },
    );
}
