import { Check } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Stepper — Figma Stepper/Step 15:797 + Stepper 15:799. 24px indicator: complete = brand/primary with a
 * 14px check; current = brand/primary-subtle + 2px brand ring + number; upcoming = bg/surface +
 * border/strong + text/tertiary number. Title Label/Medium, hint Caption (text/tertiary), gap 8.
 */
export type StepStatus = 'complete' | 'current' | 'upcoming';

export interface StepItem {
    title: React.ReactNode;
    hint?: React.ReactNode;
    status: StepStatus;
}

export function Step({ title, hint, status, number }: StepItem & { number: React.ReactNode }) {
    return (
        <li className="flex min-w-0 items-center gap-2" aria-current={status === 'current' ? 'step' : undefined}>
            <span
                className={cn(
                    'flex size-6 shrink-0 items-center justify-center rounded-full text-label-sm tabular',
                    status === 'complete' && 'bg-brand text-on-brand',
                    status === 'current' && 'border-2 border-brand bg-brand-subtle text-brand-text',
                    status === 'upcoming' && 'border border-strong bg-surface text-tertiary',
                )}
            >
                {status === 'complete' ? <Check className="size-3.5" strokeWidth={3} /> : number}
            </span>
            <span className="flex min-w-0 flex-col">
                <span className={cn('truncate text-label', status === 'upcoming' ? 'text-secondary' : 'text-primary')}>{title}</span>
                {hint ? <span className="truncate text-caption text-tertiary">{hint}</span> : null}
            </span>
        </li>
    );
}

export function Stepper({
    steps,
    orientation = 'horizontal',
    formatNumber = (n) => n,
    className,
    label,
}: {
    steps: StepItem[];
    orientation?: 'horizontal' | 'vertical';
    /** Localise the step number (Bangla digits). */
    formatNumber?: (n: number) => React.ReactNode;
    className?: string;
    label?: string;
}) {
    return (
        <ol aria-label={label} className={cn('flex', orientation === 'horizontal' ? 'items-center gap-3' : 'flex-col gap-4', className)}>
            {steps.map((step, i) => (
                <React.Fragment key={i}>
                    <Step {...step} number={formatNumber(i + 1)} />
                    {i < steps.length - 1 && orientation === 'horizontal' ? (
                        <li aria-hidden className={cn('h-px min-w-6 flex-1', step.status === 'complete' ? 'bg-brand' : 'bg-[var(--border-default)]')} />
                    ) : null}
                </React.Fragment>
            ))}
        </ol>
    );
}
