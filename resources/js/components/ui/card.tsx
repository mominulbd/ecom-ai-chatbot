import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Card — Figma 13:576: bg/surface, 1px border/default, radius 12, padding 20, gap 16.
 * `elevation="raised"` adds Elevation/md. Header: Title (16/24 semibold) + Body/Small description, gap 4.
 */
export function Card({ className, elevation = 'flat', ...props }: React.ComponentProps<'div'> & { elevation?: 'flat' | 'raised' | 'xs' }) {
    return (
        <div
            data-slot="card"
            className={cn(
                'flex flex-col gap-4 rounded-lg border border-default bg-surface p-5 text-primary',
                elevation === 'raised' && 'shadow-md',
                elevation === 'xs' && 'shadow-xs',
                className,
            )}
            {...props}
        />
    );
}

export function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
    return <div className={cn('flex items-start gap-3', className)} {...props} />;
}

/** Wraps title + description inside CardHeader. */
export function CardTitles({ className, ...props }: React.ComponentProps<'div'>) {
    return <div className={cn('flex min-w-0 flex-1 flex-col gap-1', className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.ComponentProps<'h3'>) {
    return <h3 className={cn('text-title text-primary', className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.ComponentProps<'p'>) {
    return <p className={cn('text-body-sm text-secondary', className)} {...props} />;
}

/** Right side of the header (icon button, link). */
export function CardAction({ className, ...props }: React.ComponentProps<'div'>) {
    return <div className={cn('ms-auto flex shrink-0 items-center gap-2', className)} {...props} />;
}

export function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
    return <div className={cn('min-w-0', className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
    return <div className={cn('flex items-center gap-2', className)} {...props} />;
}
