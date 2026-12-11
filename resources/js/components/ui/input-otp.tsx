import { OTPInput, OTPInputContext } from 'input-otp';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * OTP Input — Figma 01 Auth local component 33:9693: six 48×56 boxes (radius 8, border/control,
 * EN/H3 digits), split 3 – 3 by a dash. Active = border/focus + Focus/Ring; error = status/danger.
 */
export function InputOTP({
    className,
    containerClassName,
    invalid,
    ...props
}: React.ComponentProps<typeof OTPInput> & { containerClassName?: string; invalid?: boolean }) {
    return (
        <OTPInput
            data-invalid={invalid || undefined}
            aria-invalid={invalid || undefined}
            containerClassName={cn('group/otp flex items-center gap-2 has-disabled:opacity-60', containerClassName)}
            className={cn('disabled:cursor-not-allowed', className)}
            {...props}
        />
    );
}

export function InputOTPGroup({ className, ...props }: React.ComponentProps<'div'>) {
    return <div className={cn('flex items-center gap-2', className)} {...props} />;
}

export function InputOTPSlot({ index, className }: { index: number; className?: string }) {
    const ctx = React.useContext(OTPInputContext);
    const slot = ctx.slots[index];

    return (
        <div
            data-active={slot?.isActive || undefined}
            className={cn(
                'relative flex h-14 w-12 items-center justify-center rounded-md border border-control bg-surface font-sans text-h3 text-primary tabular transition-[border-color,box-shadow]',
                'data-[active]:border-focus data-[active]:shadow-focus',
                'group-data-[invalid]/otp:border-danger group-data-[invalid]/otp:data-[active]:shadow-focus-danger',
                className,
            )}
        >
            {slot?.char}
            {slot?.hasFakeCaret ? (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="h-6 w-px animate-pulse bg-[var(--text-primary)]" />
                </div>
            ) : null}
        </div>
    );
}

export function InputOTPSeparator(props: React.ComponentProps<'div'>) {
    return (
        <div role="separator" className="h-0.5 w-3 rounded-full bg-[var(--border-strong)]" {...props} />
    );
}
