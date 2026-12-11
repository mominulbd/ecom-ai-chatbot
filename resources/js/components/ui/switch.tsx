import * as SwitchPrimitive from '@radix-ui/react-switch';
import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SwitchProps extends React.ComponentProps<typeof SwitchPrimitive.Root> {
    size?: 'sm' | 'md';
    label?: React.ReactNode;
    description?: React.ReactNode;
    /** `ai` uses the violet accent (AI on/off toggles only). */
    tone?: 'brand' | 'ai' | 'success';
    /** Put the label before the switch (settings rows). */
    labelPosition?: 'start' | 'end';
}

/**
 * Toggle — Figma 10:589: md track 36×20 / knob 16, sm 28×16 / knob 12, padding 2, control/track-off → brand/primary.
 */
export function Switch({ className, size = 'md', label, description, tone = 'brand', labelPosition = 'end', id, ...props }: SwitchProps) {
    const autoId = React.useId();
    const sid = id ?? `sw${autoId.replace(/:/g, '')}`;
    const control = (
        <SwitchPrimitive.Root
            id={sid}
            className={cn(
                'peer inline-flex shrink-0 items-center rounded-full bg-track-off p-0.5 outline-none transition-colors',
                'focus-visible:shadow-focus disabled:cursor-not-allowed disabled:opacity-50',
                tone === 'brand' && 'data-[state=checked]:bg-brand',
                tone === 'ai' && 'data-[state=checked]:bg-accent',
                tone === 'success' && 'data-[state=checked]:bg-success',
                size === 'md' ? 'h-5 w-9' : 'h-4 w-7',
                className,
            )}
            {...props}
        >
            <SwitchPrimitive.Thumb
                className={cn(
                    'pointer-events-none block rounded-full bg-knob shadow-xs transition-transform duration-200 data-[state=unchecked]:translate-x-0',
                    size === 'md'
                        ? 'size-4 data-[state=checked]:translate-x-4 rtl:data-[state=checked]:-translate-x-4'
                        : 'size-3 data-[state=checked]:translate-x-3 rtl:data-[state=checked]:-translate-x-3',
                )}
            />
        </SwitchPrimitive.Root>
    );

    if (!label) {
        return control;
    }

    const text = (
        <label htmlFor={sid} className={cn('flex min-w-0 cursor-pointer flex-col text-primary', size === 'md' ? 'text-body' : 'text-body-sm')}>
            {label}
            {description ? <span className="text-caption text-tertiary">{description}</span> : null}
        </label>
    );

    return labelPosition === 'start' ? (
        <div className="flex items-start justify-between gap-4">
            {text}
            {control}
        </div>
    ) : (
        <div className="flex items-start gap-2">
            {control}
            {text}
        </div>
    );
}
