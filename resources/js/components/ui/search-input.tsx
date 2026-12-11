import { Search, X } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Kbd } from './kbd';

export interface SearchInputProps extends Omit<React.ComponentProps<'input'>, 'size' | 'type'> {
    size?: 'sm' | 'md';
    /** Show a ⌘K hint and focus the field on ⌘K / Ctrl+K. */
    shortcut?: boolean;
    /** Show a clear (×) button when there is a value; requires `onClear` or a controlled value. */
    onClear?: () => void;
    clearLabel?: string;
    containerClassName?: string;
}

/**
 * Search — Figma 10:505: bg/subtle at rest → bg/surface + border/focus + ring on focus.
 * md 40px (20px icon, Body/Medium) · sm 32px (16px icon, Body/Small). ⌘K shortcut chip.
 */
export function SearchInput({
    size = 'md',
    shortcut,
    onClear,
    clearLabel = 'Clear',
    className,
    containerClassName,
    ref,
    ...props
}: SearchInputProps) {
    const inner = React.useRef<HTMLInputElement | null>(null);
    const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

    React.useEffect(() => {
        if (!shortcut) {
            return;
        }

        function onKey(e: KeyboardEvent) {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                inner.current?.focus();
            }
        }

        window.addEventListener('keydown', onKey);

        return () => window.removeEventListener('keydown', onKey);
    }, [shortcut]);

    const hasValue = props.value !== undefined && String(props.value).length > 0;

    return (
        <div className={cn('group relative flex w-full items-center', containerClassName)}>
            <Search
                aria-hidden
                className={cn(
                    'pointer-events-none absolute start-3 text-secondary',
                    size === 'sm' ? 'size-4' : 'size-5',
                )}
            />
            <input
                ref={(node) => {
                    inner.current = node;

                    if (typeof ref === 'function') {
                        ref(node);
                    } else if (ref) {
                        ref.current = node;
                    }
                }}
                type="search"
                className={cn(
                    'w-full min-w-0 rounded-md border border-control bg-subtle text-primary placeholder:text-tertiary outline-none',
                    'transition-[border-color,box-shadow,background-color] duration-150 hover:border-control-hover',
                    'focus-visible:border-focus focus-visible:bg-surface focus-visible:shadow-focus',
                    '[&::-webkit-search-cancel-button]:hidden',
                    size === 'sm' ? 'h-8 ps-9 pe-3 text-body-sm' : 'h-10 ps-10 pe-3 text-body',
                    (shortcut || onClear) && 'pe-12',
                    className,
                )}
                {...props}
            />
            {onClear && hasValue ? (
                <button
                    type="button"
                    onClick={onClear}
                    aria-label={clearLabel}
                    className="absolute end-2 flex size-6 items-center justify-center rounded-sm text-tertiary outline-none hover:bg-hover hover:text-primary focus-visible:shadow-focus"
                >
                    <X className="size-4" />
                </button>
            ) : shortcut ? (
                <Kbd className="pointer-events-none absolute end-2 group-focus-within:opacity-0">{isMac ? '⌘K' : 'Ctrl K'}</Kbd>
            ) : null}
        </div>
    );
}
