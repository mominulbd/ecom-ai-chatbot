import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Radio — Figma 10:555: 16px circle, border/control on bg/surface; selected = 5px brand/primary ring.
 * Disabled = bg/muted + border/default (selected: border/strong). Label Body/Medium, gap 8.
 */
export function RadioGroup({ className, ...props }: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
    return <RadioGroupPrimitive.Root className={cn('flex flex-col gap-3', className)} {...props} />;
}

export interface RadioGroupItemProps extends React.ComponentProps<typeof RadioGroupPrimitive.Item> {
    label?: React.ReactNode;
    description?: React.ReactNode;
}

export function RadioGroupItem({ className, label, description, id, ...props }: RadioGroupItemProps) {
    const autoId = React.useId();
    const rid = id ?? `rd${autoId.replace(/:/g, '')}`;
    const item = (
        <RadioGroupPrimitive.Item
            id={rid}
            className={cn(
                'peer size-4 shrink-0 rounded-full border border-control bg-surface outline-none transition-[border-color,border-width]',
                'hover:border-control-hover focus-visible:shadow-focus',
                'data-[state=checked]:border-[5px] data-[state=checked]:border-brand',
                'disabled:cursor-not-allowed disabled:border-default disabled:bg-muted disabled:data-[state=checked]:border-strong',
                className,
            )}
            {...props}
        />
    );

    if (!label) {
        return item;
    }

    return (
        <div className="group flex items-start gap-2">
            <span className="flex h-[1lh] items-center text-body">{item}</span>
            <label
                htmlFor={rid}
                className="flex cursor-pointer flex-col text-body text-primary group-has-[button:disabled]:cursor-not-allowed group-has-[button:disabled]:text-disabled"
            >
                {label}
                {description ? <span className="text-caption text-tertiary">{description}</span> : null}
            </label>
        </div>
    );
}
