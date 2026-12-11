import { AlertTriangle, RotateCw } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { EmptyState } from './empty-state';

/**
 * Error State (Figma 📐 Patterns › Empty · Loading · Error 28:1307): Empty State layout with a danger icon
 * tile, a retry button and an optional mono error code (Latin, e.g. "ERR_META_190 · req 8f2c").
 */
export interface ErrorStateProps {
    title: React.ReactNode;
    description?: React.ReactNode;
    retryLabel?: React.ReactNode;
    onRetry?: () => void;
    retrying?: boolean;
    code?: string;
    actions?: React.ReactNode;
    size?: 'md' | 'sm';
    className?: string;
}

export function ErrorState({ title, description, retryLabel, onRetry, retrying, code, actions, size, className }: ErrorStateProps) {
    return (
        <EmptyState
            tone="danger"
            size={size}
            icon={<AlertTriangle />}
            title={title}
            description={description}
            className={className}
            actions={
                onRetry || actions ? (
                    <>
                        {onRetry ? (
                            <Button variant="secondary" onClick={onRetry} loading={retrying} leadingIcon={<RotateCw />}>
                                {retryLabel}
                            </Button>
                        ) : null}
                        {actions}
                    </>
                ) : undefined
            }
        >
            {code ? <code className={cn('rounded-xs bg-subtle px-2 py-0.5 font-mono text-[12px] leading-4 text-tertiary')}>{code}</code> : null}
        </EmptyState>
    );
}
