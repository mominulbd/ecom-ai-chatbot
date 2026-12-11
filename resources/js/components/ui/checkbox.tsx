import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { Check, Minus } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

export interface CheckboxProps extends React.ComponentProps<typeof CheckboxPrimitive.Root> {
    label?: React.ReactNode;
    description?: React.ReactNode;
}

/**
 * Checkbox — Figma 10:541: 16px box, radius 4, border/control on bg/surface; checked = brand/primary
 * with a 12px check (minus for indeterminate). Disabled = bg/muted + border/default. Label Body/Medium, gap 8.
 */
export function Checkbox({ className, label, description, id, ...props }: CheckboxProps) {
    const autoId = React.useId();
    const cid = id ?? `cb${autoId.replace(/:/g, '')}`;
    const box = (
        <CheckboxPrimitive.Root
            id={cid}
            className={cn(
                'peer flex size-4 shrink-0 items-center justify-center rounded-xs border border-control bg-surface text-on-brand outline-none',
                'transition-colors hover:border-control-hover focus-visible:shadow-focus',
                'data-[state=checked]:border-brand data-[state=checked]:bg-brand',
                'data-[state=indeterminate]:border-brand data-[state=indeterminate]:bg-brand',
                'disabled:cursor-not-allowed disabled:border-default disabled:bg-muted disabled:text-disabled',
                'aria-[invalid=true]:border-danger',
                className,
            )}
            {...props}
        >
            <CheckboxPrimitive.Indicator className="flex items-center justify-center">
                {props.checked === 'indeterminate' ? (
                    <Minus className="size-3" strokeWidth={3} />
                ) : (
                    <Check className="size-3" strokeWidth={3} />
                )}
            </CheckboxPrimitive.Indicator>
        </CheckboxPrimitive.Root>
    );

    if (!label) {
        return box;
    }

    return (
        <div className="group flex items-start gap-2">
            <span className="flex h-[1lh] items-center text-body">{box}</span>
            <label
                htmlFor={cid}
                className="flex cursor-pointer flex-col text-body text-primary group-has-[button:disabled]:cursor-not-allowed group-has-[button:disabled]:text-disabled"
            >
                {label}
                {description ? <span className="text-caption text-tertiary">{description}</span> : null}
            </label>
        </div>
    );
}
