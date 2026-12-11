import * as React from 'react';
import { cn } from '@/lib/utils';
import { controlClasses } from './input';

export interface TextareaProps extends React.ComponentProps<'textarea'> {
    invalid?: boolean;
    /** Grow with content up to `maxRows`. */
    autoResize?: boolean;
    maxRows?: number;
    /** Show the Figma "0 / 500" counter (Caption, text/tertiary) when maxLength is set. */
    showCount?: boolean;
    /** Formats the counter (e.g. localised digits). */
    formatCount?: (count: number, max: number) => React.ReactNode;
}

/** Textarea — Figma 10:333: padding 12, Body/Medium, counter inside the control. */
export function Textarea({
    className,
    invalid,
    autoResize,
    maxRows = 10,
    showCount,
    formatCount,
    maxLength,
    onChange,
    rows = 4,
    ref,
    ...props
}: TextareaProps) {
    const innerRef = React.useRef<HTMLTextAreaElement | null>(null);
    const [count, setCount] = React.useState(() => String(props.value ?? props.defaultValue ?? '').length);

    const resize = React.useCallback(() => {
        const el = innerRef.current;

        if (!el || !autoResize) {
            return;
        }

        el.style.height = 'auto';
        const lineHeight = Number.parseFloat(getComputedStyle(el).lineHeight) || 20;
        const max = lineHeight * maxRows + 24;
        el.style.height = `${Math.min(el.scrollHeight + 2, max)}px`;
        el.style.overflowY = el.scrollHeight > max ? 'auto' : 'hidden';
    }, [autoResize, maxRows]);

    React.useLayoutEffect(() => {
        resize();

        if (props.value !== undefined) {
            setCount(String(props.value).length);
        }
    }, [props.value, resize]);

    const counter = showCount && maxLength;

    return (
        <div className="relative w-full">
            <textarea
                ref={(node) => {
                    innerRef.current = node;

                    if (typeof ref === 'function') {
                        ref(node);
                    } else if (ref) {
                        ref.current = node;
                    }
                }}
                rows={rows}
                maxLength={maxLength}
                onChange={(e) => {
                    setCount(e.target.value.length);
                    resize();
                    onChange?.(e);
                }}
                className={cn(
                    controlClasses,
                    'block min-h-20 resize-y p-3 text-body',
                    autoResize && 'resize-none',
                    counter && 'pb-8',
                    className,
                )}
                {...props}
                aria-invalid={invalid || props['aria-invalid'] || undefined}
            />
            {counter ? (
                <span className="pointer-events-none absolute start-3 bottom-2.5 text-caption text-tertiary tabular">
                    {formatCount ? formatCount(count, maxLength) : `${count} / ${maxLength}`}
                </span>
            ) : null}
        </div>
    );
}
