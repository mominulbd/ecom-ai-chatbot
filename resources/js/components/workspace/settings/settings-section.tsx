import type * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Settings form card (Figma 15 Settings, e.g. Business profile 33:25353): bg/surface card, radius 12,
 * header (H4, padding 20/24, bottom border) and full-width rows split by border/subtle.
 */
export function SettingsSection({
    title,
    description,
    action,
    children,
    className,
}: {
    title?: React.ReactNode;
    description?: React.ReactNode;
    action?: React.ReactNode;
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <section
            className={cn(
                'overflow-hidden rounded-lg border border-default bg-surface',
                className,
            )}
        >
            {title ? (
                <header className="flex items-start justify-between gap-4 border-b border-default px-5 py-4 sm:px-6 sm:py-5">
                    <div className="flex min-w-0 flex-col gap-1">
                        <h2 className="text-h4 text-primary">{title}</h2>
                        {description ? (
                            <p className="text-body-sm text-secondary">
                                {description}
                            </p>
                        ) : null}
                    </div>
                    {action ? <div className="shrink-0">{action}</div> : null}
                </header>
            ) : null}
            <div className="divide-y divide-subtle">{children}</div>
        </section>
    );
}

/**
 * Two-column settings row: title + description on the left (280px), controls on the right.
 * `inline` puts a single compact control on the right edge (toggles, segmented controls).
 */
export function SettingsRow({
    title,
    description,
    children,
    inline = false,
    className,
}: {
    title: React.ReactNode;
    description?: React.ReactNode;
    children: React.ReactNode;
    inline?: boolean;
    className?: string;
}) {
    return (
        <div
            className={cn(
                'flex flex-col gap-3 px-5 py-5 sm:px-6',
                inline
                    ? 'sm:flex-row sm:items-center sm:justify-between sm:gap-6'
                    : 'md:grid md:grid-cols-[minmax(0,280px)_minmax(0,1fr)] md:gap-8',
                className,
            )}
        >
            <div className="flex min-w-0 flex-col gap-1">
                <h3 className="text-label-lg text-primary">{title}</h3>
                {description ? (
                    <p className="text-body-sm text-secondary">{description}</p>
                ) : null}
            </div>
            <div
                className={cn(
                    'flex min-w-0 flex-col gap-4',
                    inline && 'sm:shrink-0 sm:items-end',
                )}
            >
                {children}
            </div>
        </div>
    );
}
