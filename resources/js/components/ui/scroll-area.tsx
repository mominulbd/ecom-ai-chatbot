import * as ScrollAreaPrimitive from '@radix-ui/react-scroll-area';
import * as React from 'react';
import { cn } from '@/lib/utils';

export function ScrollArea({ className, children, viewportRef, ...props }: React.ComponentProps<typeof ScrollAreaPrimitive.Root> & { viewportRef?: React.Ref<HTMLDivElement> }) {
    return (
        <ScrollAreaPrimitive.Root className={cn('relative overflow-hidden', className)} {...props}>
            <ScrollAreaPrimitive.Viewport ref={viewportRef} className="size-full rounded-[inherit] outline-none focus-visible:shadow-focus">
                {children}
            </ScrollAreaPrimitive.Viewport>
            <ScrollBar />
            <ScrollAreaPrimitive.Corner />
        </ScrollAreaPrimitive.Root>
    );
}

export function ScrollBar({ className, orientation = 'vertical', ...props }: React.ComponentProps<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>) {
    return (
        <ScrollAreaPrimitive.ScrollAreaScrollbar
            orientation={orientation}
            className={cn('flex touch-none p-0.5 transition-colors select-none', orientation === 'vertical' ? 'h-full w-2.5' : 'h-2.5 flex-col', className)}
            {...props}
        >
            <ScrollAreaPrimitive.ScrollAreaThumb className="relative flex-1 rounded-full bg-[var(--border-strong)] hover:bg-[var(--border-hover)]" />
        </ScrollAreaPrimitive.ScrollAreaScrollbar>
    );
}
