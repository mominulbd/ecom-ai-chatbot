import * as ProgressPrimitive from '@radix-ui/react-progress';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Progress Bar — Figma 11:745: 8px bg/muted track (radius full), fill by tone; optional header with
 * Label/Medium label (text/primary) and Caption value (text/secondary), gap 8.
 */
const FILL = {
    brand: 'bg-brand',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
    ai: 'bg-accent',
} as const;

export interface ProgressProps extends Omit<React.ComponentProps<typeof ProgressPrimitive.Root>, 'value'> {
    /** 0–100. */
    value: number;
    tone?: keyof typeof FILL;
    size?: 'sm' | 'md';
    label?: React.ReactNode;
    valueLabel?: React.ReactNode;
}

export function Progress({ value, tone = 'brand', size = 'md', label, valueLabel, className, ...props }: ProgressProps) {
    const pct = Math.max(0, Math.min(100, value));
    const bar = (
        <ProgressPrimitive.Root
            value={pct}
            className={cn('relative w-full overflow-hidden rounded-full bg-muted', size === 'md' ? 'h-2' : 'h-1', !label && !valueLabel && className)}
            {...props}
        >
            <ProgressPrimitive.Indicator
                className={cn('h-full rounded-full transition-[width] duration-500 ease-out', FILL[tone])}
                style={{ width: `${pct}%` }}
            />
        </ProgressPrimitive.Root>
    );

    if (!label && !valueLabel) {
        return bar;
    }

    return (
        <div className={cn('flex flex-col gap-2', className)}>
            <div className="flex items-center justify-between gap-2">
                <span className="truncate text-label text-primary">{label}</span>
                {valueLabel ? <span className="shrink-0 text-caption text-secondary tabular">{valueLabel}</span> : null}
            </div>
            {bar}
        </div>
    );
}
