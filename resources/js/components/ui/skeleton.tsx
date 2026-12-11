import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Skeleton — Figma 11:755: Line (12px, radius 4) · Circle · Block (radius 8) · List item
 * (40px circle + 12px/10px lines, padding 12, gap 12). Fill bg/muted with a soft shimmer.
 */
export function Skeleton({ className, shape = 'line', ...props }: React.ComponentProps<'div'> & { shape?: 'line' | 'circle' | 'block' }) {
    return (
        <div
            aria-hidden
            className={cn(
                'skeleton-shimmer',
                shape === 'line' && 'h-3 rounded-xs',
                shape === 'circle' && 'size-10 rounded-full',
                shape === 'block' && 'h-30 rounded-md',
                className,
            )}
            {...props}
        />
    );
}

export function SkeletonListItem({ className, lines = 2 }: { className?: string; lines?: 1 | 2 }) {
    return (
        <div className={cn('flex items-center gap-3 p-3', className)} aria-hidden>
            <Skeleton shape="circle" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Skeleton className="h-3 w-2/3 max-w-40" />
                {lines === 2 ? <div className="h-2.5 w-full max-w-56 rounded-xs bg-subtle" /> : null}
            </div>
        </div>
    );
}

/** Screen-reader friendly loading region: wraps skeletons with role="status". */
export function LoadingRegion({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
    return (
        <div role="status" aria-live="polite" aria-busy="true" className={className}>
            <span className="sr-only">{label}</span>
            {children}
        </div>
    );
}
