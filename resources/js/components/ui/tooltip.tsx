import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Tooltip — Figma 16:702: bg/inverse bubble, px8 py4, radius 6, Label/Small in text/inverse, 10×5 arrow.
 * `<TooltipProvider>` is mounted once at the app root.
 */
export const TooltipProvider = TooltipPrimitive.Provider;
export const TooltipRoot = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export function TooltipContent({
    className,
    sideOffset = 6,
    children,
    ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>) {
    return (
        <TooltipPrimitive.Portal>
            <TooltipPrimitive.Content
                sideOffset={sideOffset}
                className={cn(
                    'z-[70] max-w-xs rounded-sm bg-inverse px-2 py-1 text-label-sm text-inverse',
                    'animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95',
                    className,
                )}
                {...props}
            >
                {children}
                <TooltipPrimitive.Arrow width={10} height={5} className="fill-[var(--bg-inverse)]" />
            </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
    );
}

export interface TooltipProps {
    content: React.ReactNode;
    children: React.ReactNode;
    side?: 'top' | 'bottom' | 'left' | 'right';
    align?: 'start' | 'center' | 'end';
    delayDuration?: number;
    /** Render the trigger without a tooltip (e.g. when the label is visible). */
    disabled?: boolean;
    className?: string;
}

/** Convenience wrapper: `<Tooltip content="Label"><button /></Tooltip>`. */
export function Tooltip({ content, children, side = 'top', align = 'center', delayDuration, disabled, className }: TooltipProps) {
    if (disabled || !content) {
        return <>{children}</>;
    }

    return (
        <TooltipPrimitive.Root delayDuration={delayDuration}>
            <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
            <TooltipContent side={side} align={align} className={className}>
                {content}
            </TooltipContent>
        </TooltipPrimitive.Root>
    );
}
