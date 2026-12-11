import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Spinner } from './spinner';
import { Tooltip } from './tooltip';

/**
 * Icon Button — Figma 8:771. sm 32 (icon 16) · md 40 (icon 20) · lg 48 (icon 24), radius 8.
 * `label` is required (aria-label) and shown as a tooltip unless `tooltip={false}`.
 */
export const iconButtonVariants = cva(
    [
        'relative inline-flex shrink-0 items-center justify-center rounded-md transition-colors duration-150',
        'outline-none focus-visible:shadow-focus disabled:pointer-events-none',
        '[&_svg]:pointer-events-none [&_svg]:shrink-0',
    ],
    {
        variants: {
            variant: {
                primary: 'bg-brand text-on-brand hover:bg-brand-hover active:bg-brand-pressed disabled:bg-muted disabled:text-disabled',
                secondary: 'border border-strong bg-surface text-primary hover:bg-hover disabled:border-default disabled:text-disabled',
                ghost: 'text-primary hover:bg-hover data-[state=open]:bg-hover disabled:text-disabled',
                danger: 'text-danger-text hover:bg-danger-subtle disabled:text-disabled',
                ai: 'bg-accent-subtle text-accent-text hover:brightness-95 dark:hover:brightness-125',
                /** For the always-dark sidebar. */
                sidebar: 'text-secondary hover:bg-nav-hover hover:text-primary',
            },
            size: {
                xs: 'size-6 rounded-sm [&_svg]:size-3.5',
                sm: 'size-8 [&_svg]:size-4',
                md: 'size-10 [&_svg]:size-5',
                lg: 'size-12 [&_svg]:size-6',
            },
            round: { true: 'rounded-full' },
        },
        defaultVariants: { variant: 'ghost', size: 'md' },
    },
);

export interface IconButtonProps
    extends Omit<React.ComponentProps<'button'>, 'children'>,
        VariantProps<typeof iconButtonVariants> {
    label: string;
    icon: React.ReactNode;
    tooltip?: boolean;
    tooltipSide?: 'top' | 'bottom' | 'left' | 'right';
    loading?: boolean;
}

export function IconButton({
    className,
    variant,
    size,
    round,
    label,
    icon,
    tooltip = true,
    tooltipSide = 'bottom',
    loading,
    disabled,
    type,
    ...props
}: IconButtonProps) {
    const button = (
        <button
            type={type ?? 'button'}
            aria-label={label}
            className={cn(iconButtonVariants({ variant, size, round }), className)}
            disabled={disabled || loading}
            {...props}
        >
            {loading ? <Spinner /> : icon}
        </button>
    );

    if (!tooltip) {
        return button;
    }

    return (
        <Tooltip content={label} side={tooltipSide}>
            {button}
        </Tooltip>
    );
}
