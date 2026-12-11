import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import { X } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Badge — Figma 11:432. Pill (radius full), md 24px / sm 20px, padding 0 8, gap 4, Label/Medium (md) or
 * Label/Small (sm). Tones map to the status subtle/text pairs; AI uses the violet accent.
 */
export const badgeVariants = cva(
    'inline-flex max-w-full shrink-0 items-center gap-1 rounded-full px-2 whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0',
    {
        variants: {
            tone: {
                neutral: 'bg-subtle text-secondary',
                brand: 'bg-brand-subtle text-brand-text',
                success: 'bg-success-subtle text-success-text',
                warning: 'bg-warning-subtle text-warning-text',
                danger: 'bg-danger-subtle text-danger-text',
                info: 'bg-info-subtle text-info-text',
                ai: 'bg-accent-subtle text-accent-text',
                outline: 'border border-default bg-transparent text-secondary',
                solid: 'bg-brand text-on-brand',
                'solid-danger': 'bg-danger text-on-brand',
            },
            size: {
                sm: 'h-5 text-label-sm',
                md: 'h-6 text-label',
            },
        },
        defaultVariants: { tone: 'neutral', size: 'md' },
    },
);

const DOT: Record<string, string> = {
    neutral: 'bg-fg-tertiary',
    brand: 'bg-brand',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
    info: 'bg-info',
    ai: 'bg-accent',
    outline: 'bg-fg-tertiary',
    solid: 'bg-white',
    'solid-danger': 'bg-white',
};

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>['tone']>;

export interface BadgeProps extends React.ComponentProps<'span'>, VariantProps<typeof badgeVariants> {
    /** Leading 6px status dot (Figma "Show dot"). */
    dot?: boolean;
    pulse?: boolean;
    icon?: React.ReactNode;
    /** Removable filter tag (Figma "Removable"). */
    onRemove?: () => void;
    removeLabel?: string;
}

export function Badge({ className, tone, size, dot, pulse, icon, onRemove, removeLabel = 'Remove', children, ...props }: BadgeProps) {
    const t = tone ?? 'neutral';

    return (
        <span className={cn(badgeVariants({ tone, size }), className)} {...props}>
            {dot ? (
                <span className="relative flex size-1.5 shrink-0">
                    {pulse ? <span className={cn('absolute inset-0 animate-ping rounded-full opacity-60', DOT[t])} /> : null}
                    <span className={cn('relative size-1.5 rounded-full', DOT[t])} />
                </span>
            ) : null}
            {icon}
            <span className="truncate">{children}</span>
            {onRemove ? (
                <button
                    type="button"
                    onClick={onRemove}
                    aria-label={removeLabel}
                    className="-me-1 flex size-4 items-center justify-center rounded-full opacity-70 outline-none hover:bg-hover hover:opacity-100 focus-visible:shadow-focus [&_svg]:size-3"
                >
                    <X />
                </button>
            ) : null}
        </span>
    );
}

/** Small count pill (nav counters, tab counts): 20px high, padding 0 8, Label/Small. */
export function CountBadge({ className, tone = 'neutral', children, ...props }: React.ComponentProps<'span'> & { tone?: 'neutral' | 'brand' | 'danger' | 'muted' }) {
    return (
        <span
            className={cn(
                'inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-2 text-label-sm tabular',
                tone === 'neutral' && 'bg-subtle text-secondary',
                tone === 'muted' && 'bg-muted text-secondary',
                tone === 'brand' && 'bg-brand text-on-brand',
                tone === 'danger' && 'bg-danger text-on-brand',
                className,
            )}
            {...props}
        >
            {children}
        </span>
    );
}
