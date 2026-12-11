import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import { Eye, EyeOff } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Shared control skin — Figma Input 10:297:
 * bg/surface · 1px border/control · radius 8 · hover border/control-hover ·
 * focus border/focus + Focus/Ring · error status/danger · disabled bg/subtle + border/default + text/disabled.
 * Placeholder text/tertiary, value text/primary (Body/Medium).
 */
export const controlClasses = [
    'w-full min-w-0 rounded-md border border-control bg-surface text-primary placeholder:text-tertiary',
    'transition-[border-color,box-shadow] duration-150 outline-none',
    'hover:border-control-hover',
    'focus-visible:border-focus focus-visible:shadow-focus',
    'disabled:cursor-not-allowed disabled:border-default disabled:bg-subtle disabled:text-disabled disabled:placeholder:text-disabled',
    'aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:shadow-focus-danger',
].join(' ');

export const inputVariants = cva(controlClasses, {
    variants: {
        size: {
            sm: 'h-8 px-3 text-body-sm',
            md: 'h-10 px-3 text-body',
            lg: 'h-12 px-4 text-body-lg',
        },
    },
    defaultVariants: { size: 'md' },
});

export interface InputProps
    extends Omit<React.ComponentProps<'input'>, 'size' | 'prefix'>,
        VariantProps<typeof inputVariants> {
    /** Icon inside the left edge (Figma "Show leading icon", 20px at md, 16px at sm). */
    leadingIcon?: React.ReactNode;
    /** Element inside the right edge (unit, button, kbd). */
    trailing?: React.ReactNode;
    /** Static prefix segment, e.g. "+880" or "৳" (Figma Phone Input). */
    prefix?: React.ReactNode;
    invalid?: boolean;
    containerClassName?: string;
}

export function Input({
    className,
    containerClassName,
    size,
    leadingIcon,
    trailing,
    prefix,
    invalid,
    type = 'text',
    ...props
}: InputProps) {
    const iconSize = size === 'sm' ? '[&_svg]:size-4' : '[&_svg]:size-5';
    const input = (
        <input
            type={type}
            data-slot="input"
            className={cn(
                inputVariants({ size }),
                leadingIcon && (size === 'sm' ? 'ps-9' : 'ps-10'),
                trailing && 'pe-10',
                prefix && 'rounded-s-none',
                'file:border-0 file:bg-transparent file:text-label [&::-webkit-search-cancel-button]:hidden',
                className,
            )}
            {...props}
            aria-invalid={invalid || props['aria-invalid'] || undefined}
        />
    );

    if (!leadingIcon && !trailing && !prefix) {
        return input;
    }

    return (
        <div className={cn('relative flex w-full items-center', containerClassName)}>
            {prefix ? (
                <span
                    className={cn(
                        'flex shrink-0 items-center gap-1.5 self-stretch rounded-s-md border border-e-0 border-default bg-subtle px-3 font-mono-id text-body-sm text-secondary',
                        size === 'sm' ? 'h-8' : size === 'lg' ? 'h-12' : 'h-10',
                    )}
                >
                    {prefix}
                </span>
            ) : null}
            <div className="relative flex min-w-0 flex-1 items-center">
                {leadingIcon ? (
                    <span className={cn('pointer-events-none absolute start-3 flex text-secondary', iconSize)}>{leadingIcon}</span>
                ) : null}
                {input}
                {trailing ? <span className="absolute end-2 flex items-center text-tertiary">{trailing}</span> : null}
            </div>
        </div>
    );
}

export interface PasswordInputProps extends Omit<InputProps, 'type' | 'trailing'> {
    showLabel?: string;
    hideLabel?: string;
}

/** Password input with a show/hide eye toggle. */
export function PasswordInput({ showLabel = 'Show password', hideLabel = 'Hide password', ...props }: PasswordInputProps) {
    const [visible, setVisible] = React.useState(false);

    return (
        <Input
            type={visible ? 'text' : 'password'}
            trailing={
                <button
                    type="button"
                    onClick={() => setVisible((v) => !v)}
                    aria-label={visible ? hideLabel : showLabel}
                    aria-pressed={visible}
                    className="flex size-7 items-center justify-center rounded-sm text-tertiary outline-none hover:bg-hover hover:text-primary focus-visible:shadow-focus [&_svg]:size-4"
                >
                    {visible ? <EyeOff /> : <Eye />}
                </button>
            }
            {...props}
        />
    );
}
