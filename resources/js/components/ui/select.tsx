import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { controlClasses } from './input';

/** Select — Figma 10:467 (same skin as Input, chevron-down 16px). Menu uses the Dropdown Menu surface. */
export const Select = SelectPrimitive.Root;
export const SelectGroup = SelectPrimitive.Group;
export const SelectValue = SelectPrimitive.Value;

export function SelectTrigger({
    className,
    children,
    size = 'md',
    leadingIcon,
    invalid,
    ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
    size?: 'sm' | 'md';
    leadingIcon?: React.ReactNode;
    invalid?: boolean;
}) {
    return (
        <SelectPrimitive.Trigger
            className={cn(
                controlClasses,
                'group flex items-center gap-2 text-start data-[placeholder]:text-tertiary',
                'data-[state=open]:border-focus data-[state=open]:shadow-focus',
                size === 'sm' ? 'h-8 px-3 text-body-sm' : 'h-10 px-3 text-body',
                className,
            )}
            {...props}
            aria-invalid={invalid || props['aria-invalid'] || undefined}
        >
            {leadingIcon ? (
                <span className={cn('flex text-secondary', size === 'sm' ? '[&_svg]:size-4' : '[&_svg]:size-5')}>
                    {leadingIcon}
                </span>
            ) : null}
            <span className="min-w-0 flex-1 truncate">{children}</span>
            <SelectPrimitive.Icon asChild>
                <ChevronDown className="size-4 shrink-0 text-secondary transition-transform group-data-[state=open]:rotate-180" />
            </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
    );
}

export function SelectContent({
    className,
    children,
    position = 'popper',
    ...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
    return (
        <SelectPrimitive.Portal>
            <SelectPrimitive.Content
                position={position}
                className={cn(
                    'relative z-[60] max-h-[min(var(--radix-select-content-available-height),360px)] min-w-[8rem] overflow-hidden',
                    'rounded-md border border-default bg-surface-raised text-primary shadow-lg',
                    'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95',
                    position === 'popper' &&
                        'w-full min-w-[var(--radix-select-trigger-width)] data-[side=bottom]:translate-y-1 data-[side=top]:-translate-y-1',
                    className,
                )}
                {...props}
            >
                <SelectPrimitive.ScrollUpButton className="flex h-6 items-center justify-center text-tertiary">
                    <ChevronUp className="size-4" />
                </SelectPrimitive.ScrollUpButton>
                <SelectPrimitive.Viewport className="p-1">{children}</SelectPrimitive.Viewport>
                <SelectPrimitive.ScrollDownButton className="flex h-6 items-center justify-center text-tertiary">
                    <ChevronDown className="size-4" />
                </SelectPrimitive.ScrollDownButton>
            </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
    );
}

export function SelectLabel({ className, ...props }: React.ComponentProps<typeof SelectPrimitive.Label>) {
    return (
        <SelectPrimitive.Label
            className={cn('px-2 pt-2 pb-1 text-overline text-overline-case text-tertiary', className)}
            {...props}
        />
    );
}

export function SelectItem({
    className,
    children,
    description,
    icon,
    ...props
}: React.ComponentProps<typeof SelectPrimitive.Item> & { description?: React.ReactNode; icon?: React.ReactNode }) {
    return (
        <SelectPrimitive.Item
            className={cn(
                'relative flex min-h-9 w-full cursor-default items-center gap-2 rounded-sm py-1.5 ps-2 pe-8 text-body text-primary outline-none select-none',
                'data-[highlighted]:bg-hover data-[disabled]:pointer-events-none data-[disabled]:text-disabled',
                className,
            )}
            {...props}
        >
            {icon ? <span className="flex text-secondary [&_svg]:size-4">{icon}</span> : null}
            <span className="flex min-w-0 flex-col">
                <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
                {description ? <span className="text-caption text-tertiary">{description}</span> : null}
            </span>
            <span className="absolute end-2 flex size-4 items-center justify-center text-brand">
                <SelectPrimitive.ItemIndicator>
                    <Check className="size-4" />
                </SelectPrimitive.ItemIndicator>
            </span>
        </SelectPrimitive.Item>
    );
}

export function SelectSeparator({ className, ...props }: React.ComponentProps<typeof SelectPrimitive.Separator>) {
    return <SelectPrimitive.Separator className={cn('-mx-1 my-1 h-px bg-[var(--border-default)]', className)} {...props} />;
}
