import * as React from 'react';
import { cn } from '@/lib/utils';

/** Keyboard hint — Figma Search › Shortcut: px4 py2, radius 4, bg/surface, border/default, EN/Mono/Small. */
export function Kbd({ className, ...props }: React.ComponentProps<'kbd'>) {
    return (
        <kbd
            className={cn(
                'inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-xs border border-default bg-surface px-1 font-mono text-[12px] leading-4 font-medium text-tertiary',
                className,
            )}
            {...props}
        />
    );
}
