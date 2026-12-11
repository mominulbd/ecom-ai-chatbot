import { Slot, Slottable } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Spinner } from './spinner';

/**
 * Button — Figma `Button` 8:580.
 * Sizes: sm 32px (px12, gap4, Label/Medium) · md 40px (px16, gap8, Label/Large) · lg 48px (px20, gap8, Title).
 * Radius 8 for all. Disabled = bg/muted + text/disabled (secondary/ghost keep their surface).
 * Variants: primary · secondary · ghost · danger, plus `ai` (violet, AI actions only), `link`.
 * shadcn names are accepted as aliases (default → primary, outline → secondary, destructive → danger).
 */
export const buttonVariants = cva(
    [
        'relative inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-md',
        'transition-[background-color,border-color,color,box-shadow] duration-150',
        'outline-none focus-visible:shadow-focus',
        'disabled:pointer-events-none aria-disabled:pointer-events-none',
        '[&_svg]:pointer-events-none [&_svg]:shrink-0',
    ],
    {
        variants: {
            variant: {
                primary:
                    'bg-brand text-on-brand hover:bg-brand-hover active:bg-brand-pressed disabled:bg-muted disabled:text-disabled aria-disabled:bg-muted aria-disabled:text-disabled',
                secondary:
                    'border border-strong bg-surface text-primary hover:bg-hover disabled:border-default disabled:text-disabled aria-disabled:border-default aria-disabled:text-disabled',
                ghost: 'text-primary hover:bg-hover data-[state=open]:bg-hover disabled:text-disabled aria-disabled:text-disabled',
                danger: 'bg-danger text-on-brand hover:bg-danger-hover focus-visible:shadow-focus-danger disabled:bg-muted disabled:text-disabled aria-disabled:bg-muted aria-disabled:text-disabled',
                'danger-ghost': 'text-danger-text hover:bg-danger-subtle disabled:text-disabled',
                ai: 'bg-accent text-on-brand hover:brightness-110 disabled:bg-muted disabled:text-disabled',
                'ai-subtle': 'bg-accent-subtle text-accent-text hover:brightness-95 dark:hover:brightness-125 disabled:text-disabled',
                'brand-subtle': 'bg-brand-subtle text-brand-text hover:brightness-95 dark:hover:brightness-125 disabled:text-disabled',
                link: 'h-auto! rounded-xs px-0! text-link underline-offset-4 hover:underline disabled:text-disabled',
                // shadcn aliases (so ported snippets keep working)
                default:
                    'bg-brand text-on-brand hover:bg-brand-hover active:bg-brand-pressed disabled:bg-muted disabled:text-disabled',
                outline:
                    'border border-strong bg-surface text-primary hover:bg-hover disabled:border-default disabled:text-disabled',
                destructive:
                    'bg-danger text-on-brand hover:bg-danger-hover focus-visible:shadow-focus-danger disabled:bg-muted disabled:text-disabled',
            },
            size: {
                xs: 'h-7 gap-1 px-2.5 text-label-sm [&_svg]:size-3.5',
                sm: 'h-8 gap-1 px-3 text-label [&_svg]:size-4',
                md: 'h-10 gap-2 px-4 text-label-lg [&_svg]:size-5',
                lg: 'h-12 gap-2 px-5 text-title [&_svg]:size-5',
                // shadcn aliases
                default: 'h-10 gap-2 px-4 text-label-lg [&_svg]:size-5',
                icon: 'size-10 p-0 [&_svg]:size-5',
            },
            block: { true: 'w-full' },
        },
        defaultVariants: { variant: 'primary', size: 'md' },
    },
);

export type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>['variant']>;
export type ButtonSize = NonNullable<VariantProps<typeof buttonVariants>['size']>;

export interface ButtonProps
    extends React.ComponentProps<'button'>,
        VariantProps<typeof buttonVariants> {
    asChild?: boolean;
    /** Shows a spinner before the label and disables the button (Figma State=Loading). */
    loading?: boolean;
    leadingIcon?: React.ReactNode;
    trailingIcon?: React.ReactNode;
}

export function Button({
    className,
    variant,
    size,
    block,
    asChild = false,
    loading = false,
    leadingIcon,
    trailingIcon,
    children,
    disabled,
    type,
    ...props
}: ButtonProps) {
    const classes = cn(buttonVariants({ variant, size, block }), className);

    if (asChild) {
        return (
            <Slot className={classes} {...props}>
                {leadingIcon}
                <Slottable>{children}</Slottable>
                {trailingIcon}
            </Slot>
        );
    }

    return (
        <button
            type={type ?? 'button'}
            className={classes}
            disabled={disabled || loading}
            aria-busy={loading || undefined}
            data-loading={loading || undefined}
            {...props}
        >
            {loading ? <Spinner className={size === 'sm' || size === 'xs' ? 'size-4' : 'size-5'} /> : leadingIcon}
            {children}
            {!loading && trailingIcon}
        </button>
    );
}
