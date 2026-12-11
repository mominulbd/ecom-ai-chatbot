import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SegmentedOption<T extends string> {
    value: T;
    label: React.ReactNode;
    icon?: React.ReactNode;
    /** Accessible name when the option shows only an icon. */
    ariaLabel?: string;
}

export interface SegmentedControlProps<T extends string> {
    value: T;
    onValueChange: (value: T) => void;
    options: SegmentedOption<T>[];
    size?: 'sm' | 'md';
    /** Accessible group label. */
    label: string;
    className?: string;
}

/**
 * Segmented Control — Figma 15:587: bg/subtle track, padding 2, gap 2, radius 8; options 28px,
 * padding 0 12, radius 6, Label/Medium. Selected = bg/surface + Elevation/xs + text/primary.
 * Also used for the Language Switch (10:679) and Theme Switch (10:719). Radio semantics + arrow keys.
 */
export function SegmentedControl<T extends string>({ value, onValueChange, options, size = 'md', label, className }: SegmentedControlProps<T>) {
    const refs = React.useRef<(HTMLButtonElement | null)[]>([]);

    function onKeyDown(e: React.KeyboardEvent, index: number) {
        const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;

        if (!dir) {
            return;
        }

        e.preventDefault();
        const next = (index + dir + options.length) % options.length;
        const opt = options[next];

        if (opt) {
            onValueChange(opt.value);
            refs.current[next]?.focus();
        }
    }

    return (
        <div role="radiogroup" aria-label={label} className={cn('inline-flex shrink-0 items-center gap-0.5 rounded-md bg-subtle p-0.5', className)}>
            {options.map((opt, i) => {
                const active = opt.value === value;

                return (
                    <button
                        key={opt.value}
                        ref={(el) => {
                            refs.current[i] = el;
                        }}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={opt.ariaLabel}
                        tabIndex={active ? 0 : -1}
                        onClick={() => onValueChange(opt.value)}
                        onKeyDown={(e) => onKeyDown(e, i)}
                        className={cn(
                            'inline-flex items-center justify-center gap-1 rounded-sm text-label whitespace-nowrap outline-none transition-[background-color,color,box-shadow] focus-visible:shadow-focus [&_svg]:size-4',
                            size === 'sm' ? 'h-6 px-2' : 'h-7 px-3',
                            active ? 'bg-surface text-primary shadow-xs' : 'text-secondary hover:text-primary',
                        )}
                    >
                        {opt.icon}
                        {opt.label}
                    </button>
                );
            })}
        </div>
    );
}
