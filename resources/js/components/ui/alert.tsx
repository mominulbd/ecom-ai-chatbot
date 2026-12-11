import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Alert Banner — Figma 16:1149: status/*-subtle fill, radius 8, padding 12/16, gap 12, 20px status icon,
 * Label/Large title (text/primary), Body/Small description (text/secondary), optional Label/Medium action
 * in status/*-text, optional 16px dismiss.
 */
const alertVariants = cva('relative flex w-full items-start gap-3 rounded-md px-4 py-3 text-primary', {
    variants: {
        type: {
            success: 'bg-success-subtle',
            error: 'bg-danger-subtle',
            warning: 'bg-warning-subtle',
            info: 'bg-info-subtle',
            ai: 'bg-accent-subtle',
            neutral: 'bg-subtle',
        },
    },
    defaultVariants: { type: 'info' },
});

const ICON: Record<string, { icon: LucideIcon; className: string; action: string }> = {
    success: { icon: CheckCircle2, className: 'text-success', action: 'text-success-text' },
    error: { icon: XCircle, className: 'text-danger', action: 'text-danger-text' },
    warning: { icon: AlertTriangle, className: 'text-warning', action: 'text-warning-text' },
    info: { icon: Info, className: 'text-info', action: 'text-info-text' },
    ai: { icon: Info, className: 'text-accent', action: 'text-accent-text' },
    neutral: { icon: Info, className: 'text-secondary', action: 'text-link' },
};

export type AlertType = NonNullable<VariantProps<typeof alertVariants>['type']>;

export interface AlertProps extends Omit<React.ComponentProps<'div'>, 'title'>, VariantProps<typeof alertVariants> {
    title?: React.ReactNode;
    description?: React.ReactNode;
    /** Action link/button rendered at the end (use `<AlertAction>`). */
    action?: React.ReactNode;
    icon?: React.ReactNode | false;
    onDismiss?: () => void;
    dismissLabel?: string;
    /** shadcn alias: variant="destructive" → type="error". */
    variant?: 'default' | 'destructive';
}

export function Alert({ className, type, variant, title, description, action, icon, onDismiss, dismissLabel = 'Dismiss', children, ...props }: AlertProps) {
    const resolved = type ?? (variant === 'destructive' ? 'error' : 'info');
    const meta = ICON[resolved];
    const Icon = meta.icon;

    return (
        <div role={resolved === 'error' || resolved === 'warning' ? 'alert' : 'status'} data-type={resolved} className={cn(alertVariants({ type: resolved }), 'group/alert', className)} {...props}>
            {icon === false ? null : (icon ?? <Icon className={cn('size-5 shrink-0', meta.className)} aria-hidden />)}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                {title ? <p className="text-label-lg text-primary">{title}</p> : null}
                {description ? <div className="text-body-sm text-secondary">{description}</div> : null}
                {children}
            </div>
            {action ? <div className={cn('shrink-0 self-center text-label', meta.action)}>{action}</div> : null}
            {onDismiss ? (
                <button
                    type="button"
                    onClick={onDismiss}
                    aria-label={dismissLabel}
                    className="flex size-5 shrink-0 items-center justify-center self-center rounded-xs text-secondary outline-none hover:text-primary focus-visible:shadow-focus"
                >
                    <X className="size-4" />
                </button>
            ) : null}
        </div>
    );
}

/** shadcn-compatible parts. */
export function AlertTitle({ className, ...props }: React.ComponentProps<'p'>) {
    return <p className={cn('text-label-lg text-primary', className)} {...props} />;
}

export function AlertDescription({ className, ...props }: React.ComponentProps<'div'>) {
    return <div className={cn('text-body-sm text-secondary', className)} {...props} />;
}

/** Text action styled in the alert's status colour (inherits from the action slot). */
export function AlertAction({ className, ...props }: React.ComponentProps<'button'>) {
    return <button type="button" className={cn('rounded-xs text-label outline-none hover:underline focus-visible:shadow-focus', className)} {...props} />;
}
