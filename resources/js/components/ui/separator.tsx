import * as SeparatorPrimitive from '@radix-ui/react-separator';
import * as React from 'react';
import { cn } from '@/lib/utils';

export function Separator({ className, orientation = 'horizontal', decorative = true, ...props }: React.ComponentProps<typeof SeparatorPrimitive.Root>) {
    return (
        <SeparatorPrimitive.Root
            decorative={decorative}
            orientation={orientation}
            className={cn('shrink-0 bg-[var(--border-default)]', orientation === 'horizontal' ? 'h-px w-full' : 'h-full w-px', className)}
            {...props}
        />
    );
}

/** "অথবা" divider — Figma Or Divider 33:9577: two border/default rules + Caption text/secondary. */
export function OrDivider({ children, className }: { children: React.ReactNode; className?: string }) {
    return (
        <div className={cn('flex items-center gap-3', className)}>
            <span className="h-px flex-1 bg-[var(--border-default)]" />
            <span className="text-caption text-secondary">{children}</span>
            <span className="h-px flex-1 bg-[var(--border-default)]" />
        </div>
    );
}
