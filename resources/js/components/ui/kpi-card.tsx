import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Skeleton } from './skeleton';

/**
 * KPI Stat Card — Figma 13:486: bg/surface, border/default, radius 12, padding 20, gap 12, Elevation/xs.
 * Header: Label/Medium label (text/secondary) + 32px icon tile (radius 8, brand/primary-subtle, 16px icon).
 * Value H1. Trend row: delta pill (20px, padding 2/8/2/4, gap 2, 14px trend icon, Label/Small) + Caption comparison.
 * `lowerIsBetter` flips the colours (a decrease is green).
 */
export interface KpiCardProps {
    label: React.ReactNode;
    value: React.ReactNode;
    /** Pre-formatted delta, e.g. "+১২.৫%". */
    delta?: React.ReactNode;
    trend?: 'up' | 'down' | 'neutral';
    lowerIsBetter?: boolean;
    comparison?: React.ReactNode;
    icon?: React.ReactNode;
    /** Icon tile tone (AI metrics use `ai`). */
    iconTone?: 'brand' | 'ai' | 'success' | 'warning' | 'danger' | 'info';
    loading?: boolean;
    className?: string;
    children?: React.ReactNode;
}

const ICON_TONE = {
    brand: 'bg-brand-subtle text-brand-text',
    ai: 'bg-accent-subtle text-accent-text',
    success: 'bg-success-subtle text-success-text',
    warning: 'bg-warning-subtle text-warning-text',
    danger: 'bg-danger-subtle text-danger-text',
    info: 'bg-info-subtle text-info-text',
} as const;

export function KpiCard({ label, value, delta, trend = 'neutral', lowerIsBetter, comparison, icon, iconTone = 'brand', loading, className, children }: KpiCardProps) {
    const good = trend === 'neutral' ? null : (trend === 'up') !== Boolean(lowerIsBetter);
    const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : Minus;

    return (
        <div className={cn('flex min-w-0 flex-col gap-3 rounded-lg border border-default bg-surface p-5 shadow-xs', className)}>
            <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-label text-secondary">{label}</span>
                {icon ? (
                    <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-md [&_svg]:size-4', ICON_TONE[iconTone])}>{icon}</span>
                ) : null}
            </div>
            {loading ? (
                <Skeleton className="h-[38px] w-28" />
            ) : (
                <div className="truncate text-h1 text-primary tabular">{value}</div>
            )}
            {delta || comparison ? (
                <div className="flex min-w-0 items-center gap-2">
                    {delta ? (
                        <span
                            className={cn(
                                'inline-flex h-5 shrink-0 items-center gap-0.5 rounded-full py-0.5 ps-1 pe-2 text-label-sm tabular',
                                good === null ? 'bg-subtle text-secondary' : good ? 'bg-success-subtle text-success-text' : 'bg-danger-subtle text-danger-text',
                            )}
                        >
                            <TrendIcon className="size-3.5" aria-hidden />
                            {delta}
                        </span>
                    ) : null}
                    {comparison ? <span className="truncate text-caption text-tertiary">{comparison}</span> : null}
                </div>
            ) : null}
            {children}
        </div>
    );
}
