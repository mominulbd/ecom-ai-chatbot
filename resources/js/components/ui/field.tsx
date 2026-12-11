import { AlertCircle } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Label } from './label';

/** Helper text under a control — Figma Input › Helper: Caption in text/tertiary. */
export function FieldHint({ className, ...props }: React.ComponentProps<'p'>) {
    return <p className={cn('text-caption text-tertiary', className)} {...props} />;
}

/** Error text — Figma Input State=Error: 14px alert-circle + Caption in status/danger-text. */
export function FieldError({ className, children, ...props }: React.ComponentProps<'p'>) {
    if (!children) {
        return null;
    }

    return (
        <p role="alert" className={cn('flex items-start gap-1 text-caption text-danger-text', className)} {...props}>
            <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden />
            <span>{children}</span>
        </p>
    );
}

export interface FieldProps {
    label?: React.ReactNode;
    /** Helper text below the control; replaced by `error` when present. */
    hint?: React.ReactNode;
    error?: React.ReactNode;
    required?: boolean;
    disabled?: boolean;
    /** Element aligned right of the label (e.g. "Forgot password?"). */
    labelAside?: React.ReactNode;
    className?: string;
    id?: string;
    /** Keep the helper row's height when empty (Figma auth inputs reserve it), so errors don't shift the layout. */
    reserveMessage?: boolean;
    /**
     * A single control element (receives `id`, `aria-describedby`, `aria-invalid`) or a render prop.
     */
    children:
        | React.ReactElement<{ id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }>
        | ((ids: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => React.ReactNode);
}

/** Label + control + helper/error with correct aria wiring (Figma Input/Textarea/Select layout, gap 4). */
export function Field({ label, hint, error, required, disabled, labelAside, className, id: idProp, reserveMessage, children }: FieldProps) {
    const autoId = React.useId();
    const id = idProp ?? `f${autoId.replace(/:/g, '')}`;
    const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
    const controlProps = {
        id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
    };

    return (
        <div className={cn('group flex flex-col gap-1', className)} data-disabled={disabled || undefined}>
            {label || labelAside ? (
                <div className="flex items-center justify-between gap-2">
                    {label ? (
                        <Label htmlFor={id} required={required}>
                            {label}
                        </Label>
                    ) : (
                        <span />
                    )}
                    {labelAside}
                </div>
            ) : null}
            {typeof children === 'function' ? children(controlProps) : React.cloneElement(children, controlProps)}
            {error ? (
                <FieldError id={`${id}-error`}>{error}</FieldError>
            ) : hint ? (
                <FieldHint id={`${id}-hint`}>{hint}</FieldHint>
            ) : reserveMessage ? (
                <span aria-hidden className="block min-h-5" />
            ) : null}
        </div>
    );
}
