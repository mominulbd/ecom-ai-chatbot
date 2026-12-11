/**
 * Admin console building blocks (Figma 19 Admin Console): stat cards with sparklines, health chips,
 * single-series bar chart with hover tooltips, key/value lists and the paginator bridge.
 * Built only from UI-kit components and design tokens.
 */
import { router } from '@inertiajs/react';
import {
    AlertTriangle,
    CheckCircle2,
    CircleHelp,
    CircleX,
    Info,
} from 'lucide-react';
import * as React from 'react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Pagination } from '@/components/ui/pagination';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { num } from './format';
import type { Health, Paginated } from './types';

/* ----------------------------------------------------------------- Sparkline */

const SPARK_TONE = {
    brand: 'text-brand',
    info: 'text-info',
    success: 'text-success',
    danger: 'text-danger',
    warning: 'text-warning',
    ai: 'text-accent',
} as const;

export type SparkTone = keyof typeof SPARK_TONE;

/** 96×32 trend line (2px stroke), decorative: the value it summarises is printed next to it. */
export function Sparkline({
    values,
    tone = 'brand',
    className,
}: {
    values: number[];
    tone?: SparkTone;
    className?: string;
}) {
    if (values.length < 2) {
        return null;
    }

    const w = 96;
    const h = 32;
    const max = Math.max(...values);
    const min = Math.min(...values);
    const span = max - min || 1;
    const points = values
        .map(
            (v, i) =>
                `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`,
        )
        .join(' ');

    return (
        <svg
            viewBox={`0 0 ${w} ${h}`}
            width={w}
            height={h}
            aria-hidden
            className={cn(
                'shrink-0 overflow-visible',
                SPARK_TONE[tone],
                className,
            )}
        >
            <polyline
                points={points}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
            />
        </svg>
    );
}

/* ----------------------------------------------------------------- Stat card */

const SUB_TONE = {
    neutral: 'text-secondary',
    success: 'text-success-text',
    danger: 'text-danger-text',
    warning: 'text-warning-text',
} as const;

/** Figma admin stat card: label, H2 value, caption + sparkline on the right. */
export function StatCard({
    label,
    value,
    sub,
    subTone = 'neutral',
    spark,
    sparkTone = 'brand',
    className,
}: {
    label: React.ReactNode;
    value: React.ReactNode;
    sub?: React.ReactNode;
    subTone?: keyof typeof SUB_TONE;
    spark?: number[];
    sparkTone?: SparkTone;
    className?: string;
}) {
    return (
        <div
            className={cn(
                'flex min-w-0 items-end justify-between gap-3 rounded-lg border border-default bg-surface px-4 py-4 shadow-xs',
                className,
            )}
        >
            <div className="flex min-w-0 flex-col gap-1">
                <span className="truncate text-label text-secondary">
                    {label}
                </span>
                <span className="truncate text-h2 text-primary tabular">
                    {value}
                </span>
                {sub ? (
                    <span
                        className={cn(
                            'truncate text-caption',
                            SUB_TONE[subTone],
                        )}
                    >
                        {sub}
                    </span>
                ) : null}
            </div>
            {spark ? (
                <Sparkline values={spark} tone={sparkTone} className="mb-3" />
            ) : null}
        </div>
    );
}

/* ---------------------------------------------------------------- Health chip */

const HEALTH: Record<
    Health,
    { tone: BadgeTone; label: string; icon: React.ReactNode }
> = {
    healthy: { tone: 'success', label: 'Healthy', icon: <CheckCircle2 /> },
    at_risk: { tone: 'warning', label: 'At risk', icon: <AlertTriangle /> },
    broken: { tone: 'danger', label: 'Broken', icon: <CircleX /> },
    degraded: { tone: 'warning', label: 'Degraded', icon: <Info /> },
    unknown: { tone: 'neutral', label: 'Unknown', icon: <CircleHelp /> },
};

/** Admin / Health Chip set (Figma 33:561). */
export function HealthChip({
    health,
    size = 'sm',
}: {
    health: Health;
    size?: 'sm' | 'md';
}) {
    const h = HEALTH[health] ?? HEALTH.unknown;

    return (
        <Badge tone={h.tone} size={size} icon={h.icon}>
            {h.label}
        </Badge>
    );
}

export function TenantStatusBadge({ status }: { status: string }) {
    return status === 'active' ? (
        <Badge tone="success" size="sm" dot>
            Active
        </Badge>
    ) : (
        <Badge tone="danger" size="sm" dot>
            Suspended
        </Badge>
    );
}

/* ----------------------------------------------------------------- Bar chart */

export type BarDatum = { key: string; label: string; value: number };

/**
 * Single-series column chart (thin marks, 4px rounded tops, recessive baseline). One series → no legend;
 * the card title names it. Hover/focus a column for its exact value. Optional dashed threshold line and
 * a highlighted (danger) last bar for anomalies.
 */
export function BarChart({
    data,
    format = (v) => num(v),
    height = 180,
    threshold,
    thresholdLabel,
    highlightLast = false,
    tone = 'ai',
    ariaLabel,
}: {
    data: BarDatum[];
    format?: (v: number) => string;
    height?: number;
    threshold?: number;
    thresholdLabel?: string;
    highlightLast?: boolean;
    tone?: 'ai' | 'brand';
    ariaLabel: string;
}) {
    const max = Math.max(1, threshold ?? 0, ...data.map((d) => d.value));
    const ticks = data.length
        ? [
              0,
              Math.floor(data.length / 4),
              Math.floor(data.length / 2),
              Math.floor((data.length * 3) / 4),
              data.length - 1,
          ]
        : [];

    return (
        <figure className="flex flex-col gap-2" aria-label={ariaLabel}>
            <div className="relative" style={{ height }}>
                {threshold !== undefined ? (
                    <div
                        className="pointer-events-none absolute inset-x-0 border-t border-dashed border-strong"
                        style={{ bottom: `${(threshold / max) * 100}%` }}
                        aria-hidden
                    />
                ) : null}
                <div className="absolute inset-0 flex items-end gap-1 border-b border-subtle">
                    {data.map((d, i) => {
                        const last = highlightLast && i === data.length - 1;

                        return (
                            <Tooltip
                                key={d.key}
                                content={`${d.label} · ${format(d.value)}`}
                            >
                                <button
                                    type="button"
                                    className="group flex h-full min-w-0 flex-1 items-end outline-none focus-visible:shadow-focus"
                                    aria-label={`${d.label}: ${format(d.value)}`}
                                >
                                    <span
                                        className={cn(
                                            'block w-full rounded-t-[4px] transition-opacity group-hover:opacity-80',
                                            last
                                                ? 'bg-danger'
                                                : tone === 'ai'
                                                  ? 'bg-accent'
                                                  : 'bg-brand',
                                        )}
                                        style={{
                                            height: `${Math.max(d.value > 0 ? 2 : 0, (d.value / max) * 100)}%`,
                                        }}
                                    />
                                </button>
                            </Tooltip>
                        );
                    })}
                </div>
            </div>
            <figcaption className="relative flex h-4 justify-between text-caption text-secondary">
                {ticks
                    .filter((t, i, a) => a.indexOf(t) === i)
                    .map((t) => (
                        <span key={t}>{data[t]?.label}</span>
                    ))}
                {thresholdLabel ? (
                    <span className="absolute start-1/2 -translate-x-1/2 text-danger-text">
                        {thresholdLabel}
                    </span>
                ) : null}
            </figcaption>
        </figure>
    );
}

/** Horizontal share bar row (by model / by provider): label, value text, thin single-hue meter. */
export function ShareRow({
    label,
    value,
    share,
    mono = false,
}: {
    label: React.ReactNode;
    value: React.ReactNode;
    share: number;
    mono?: boolean;
}) {
    return (
        <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
                <span
                    className={cn(
                        'min-w-0 truncate text-label text-primary',
                        mono && 'font-mono-id',
                    )}
                >
                    {label}
                </span>
                <span className="shrink-0 text-caption text-secondary tabular">
                    {value}
                </span>
            </div>
            <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                <span
                    className="block h-full rounded-full bg-brand"
                    style={{ width: `${Math.max(1, Math.min(100, share))}%` }}
                />
            </span>
        </div>
    );
}

/* ------------------------------------------------------------ Layout helpers */

export function Panel({
    title,
    description,
    action,
    children,
    className,
}: {
    title?: React.ReactNode;
    description?: React.ReactNode;
    action?: React.ReactNode;
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <Card elevation="xs" className={cn('min-w-0', className)}>
            {title ? (
                <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-1">
                        <h2 className="text-h4 text-primary">{title}</h2>
                        {description ? (
                            <p className="text-caption text-secondary">
                                {description}
                            </p>
                        ) : null}
                    </div>
                    {action ? (
                        <div className="flex shrink-0 items-center gap-2">
                            {action}
                        </div>
                    ) : null}
                </div>
            ) : null}
            {children}
        </Card>
    );
}

export function KeyValue({
    items,
    className,
}: {
    items: { label: string; value: React.ReactNode }[];
    className?: string;
}) {
    return (
        <dl
            className={cn(
                'grid grid-cols-[minmax(7.5rem,auto)_1fr] gap-x-6 gap-y-3 text-body-sm',
                className,
            )}
        >
            {items.map((it) => (
                <React.Fragment key={it.label}>
                    <dt className="text-secondary">{it.label}</dt>
                    <dd className="min-w-0 break-words text-primary">
                        {it.value}
                    </dd>
                </React.Fragment>
            ))}
        </dl>
    );
}

/** Bridges Laravel's length-aware paginator to the UI-kit Pagination (keeps current filters). */
export function PageLinks<T>({
    page,
    noun,
    only,
}: {
    page: Paginated<T>;
    noun: string;
    only?: string[];
}) {
    const { current_page, last_page, from, to, total } = page.meta;

    return (
        <Pagination
            page={current_page}
            pageCount={last_page}
            formatNumber={(n) => num(n)}
            summary={
                total
                    ? `Showing ${num(from ?? 0)}–${num(to ?? 0)} of ${num(total)} ${noun}`
                    : undefined
            }
            onPageChange={(p) => {
                const url = new URL(window.location.href);
                url.searchParams.set('page', String(p));
                router.get(
                    url.pathname + url.search,
                    {},
                    { preserveScroll: true, preserveState: true, only },
                );
            }}
        />
    );
}

/** Update one query filter and reload (resets the page). */
export function setFilter(key: string, value: string | null | undefined) {
    const url = new URL(window.location.href);

    if (
        value === null ||
        value === undefined ||
        value === '' ||
        value === 'any'
    ) {
        url.searchParams.delete(key);
    } else {
        url.searchParams.set(key, value);
    }

    url.searchParams.delete('page');
    router.get(
        url.pathname + url.search,
        {},
        { preserveScroll: true, preserveState: true },
    );
}
