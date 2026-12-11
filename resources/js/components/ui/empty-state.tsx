import { Inbox } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Empty State — Figma 16:1151: centred, padding 32, gap 16. 56px bg/subtle circle with a 24px icon,
 * H4 title, Body/Medium description in text/secondary (max ~360px), actions row gap 8.
 */
export interface EmptyStateProps {
    icon?: React.ReactNode;
    title: React.ReactNode;
    description?: React.ReactNode;
    actions?: React.ReactNode;
    /** Icon tile tone. */
    tone?: 'neutral' | 'brand' | 'ai' | 'danger' | 'warning' | 'success';
    size?: 'md' | 'sm';
    className?: string;
    children?: React.ReactNode;
}

const TONE = {
    neutral: 'bg-subtle text-secondary',
    brand: 'bg-brand-subtle text-brand-text',
    ai: 'bg-accent-subtle text-accent-text',
    danger: 'bg-danger-subtle text-danger-text',
    warning: 'bg-warning-subtle text-warning-text',
    success: 'bg-success-subtle text-success-text',
} as const;

export function EmptyState({ icon, title, description, actions, tone = 'neutral', size = 'md', className, children }: EmptyStateProps) {
    return (
        <div className={cn('flex flex-col items-center text-center', size === 'md' ? 'gap-4 p-8' : 'gap-3 p-6', className)}>
            <span className={cn('flex items-center justify-center rounded-full [&_svg]:size-6', size === 'md' ? 'size-14' : 'size-12', TONE[tone])}>
                {icon ?? <Inbox />}
            </span>
            <div className="flex max-w-[400px] flex-col gap-1">
                <h3 className={cn('text-primary', size === 'md' ? 'text-h4' : 'text-title')}>{title}</h3>
                {description ? <p className="text-body text-secondary">{description}</p> : null}
            </div>
            {actions ? <div className="flex flex-wrap items-center justify-center gap-2">{actions}</div> : null}
            {children}
        </div>
    );
}
