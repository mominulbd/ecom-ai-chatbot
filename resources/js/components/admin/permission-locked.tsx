import { Shield } from 'lucide-react';
import * as React from 'react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { AdminAccessLevel } from '@/hooks/use-admin-access';
import { cn } from '@/lib/utils';

/**
 * Admin · "hidden for your role" panel — Figma 19, Overview / Permission denied (Support role)
 * 33:50057 "Locked revenue": bg/subtle, border/default, radius lg, padding 24, gap 16; 40px surface
 * circle with a 20px shield; Title + Body/Small secondary; secondary sm "Request access" button.
 * Reusable for whole pages (admin/forbidden) and for sections hidden inside a page (overview revenue).
 */
export function PermissionLocked({
    title,
    description,
    actionLabel,
    onAction,
    action,
    className,
}: {
    title: React.ReactNode;
    description?: React.ReactNode;
    /** Label of the default secondary button (e.g. "Request access"); omit to hide it. */
    actionLabel?: React.ReactNode;
    onAction?: () => void;
    /** Custom action slot (replaces the default button). */
    action?: React.ReactNode;
    className?: string;
}) {
    return (
        <section
            className={cn(
                'flex flex-col gap-4 rounded-lg border border-default bg-subtle p-6 sm:flex-row sm:items-center',
                className,
            )}
        >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-secondary [&_svg]:size-5">
                <Shield aria-hidden />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <h2 className="text-title text-primary">{title}</h2>
                {description ? (
                    <p className="text-body-sm text-secondary">{description}</p>
                ) : null}
            </div>
            {action ??
                (actionLabel ? (
                    <Button
                        variant="secondary"
                        size="sm"
                        leadingIcon={<Shield />}
                        onClick={onAction}
                        className="self-start sm:self-auto"
                    >
                        {actionLabel}
                    </Button>
                ) : null)}
        </section>
    );
}

const LEVEL_TONE: Record<AdminAccessLevel, BadgeTone> = {
    none: 'neutral',
    view: 'info',
    edit: 'success',
    approve: 'brand',
};

/** Permission level chip from the Roles & permissions matrix (Figma 40:32259): dot + level. */
export function AccessLevelChip({
    level,
    label,
    className,
}: {
    level: AdminAccessLevel;
    label: React.ReactNode;
    className?: string;
}) {
    return (
        <Badge
            tone={LEVEL_TONE[level]}
            size="sm"
            dot={level !== 'none'}
            className={className}
        >
            {label}
        </Badge>
    );
}
