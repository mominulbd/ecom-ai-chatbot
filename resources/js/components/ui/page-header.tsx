import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Page Header (Figma 03 Dashboard / domain screens): H1 title (BN/H1 in Bangla), Body/Medium description
 * in text/secondary, actions on the right (gap 8). Stacks on mobile.
 */
export function PageHeader({
    title,
    description,
    actions,
    meta,
    className,
    children,
}: {
    title: React.ReactNode;
    description?: React.ReactNode;
    actions?: React.ReactNode;
    /** Inline badges next to the title. */
    meta?: React.ReactNode;
    className?: string;
    children?: React.ReactNode;
}) {
    return (
        <header className={cn('flex flex-col gap-4', className)}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-h2 text-primary sm:text-h1">{title}</h1>
                        {meta}
                    </div>
                    {description ? <p className="text-body text-secondary">{description}</p> : null}
                </div>
                {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
            </div>
            {children}
        </header>
    );
}

/** Section Header: H3/H4 title + Body/Small description + trailing actions. */
export function SectionHeader({
    title,
    description,
    actions,
    size = 'md',
    as: Heading = 'h2',
    className,
}: {
    title: React.ReactNode;
    description?: React.ReactNode;
    actions?: React.ReactNode;
    size?: 'sm' | 'md';
    as?: 'h2' | 'h3' | 'h4';
    className?: string;
}) {
    return (
        <div className={cn('flex items-start justify-between gap-4', className)}>
            <div className="flex min-w-0 flex-col gap-0.5">
                <Heading className={cn('text-primary', size === 'md' ? 'text-h3' : 'text-title')}>{title}</Heading>
                {description ? <p className="text-body-sm text-secondary">{description}</p> : null}
            </div>
            {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </div>
    );
}
