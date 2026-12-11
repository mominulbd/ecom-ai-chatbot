import { X } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { controlClasses } from './input';

/**
 * Chips / tag input: Input skin with removable Badge-style chips (bg/subtle, radius full, Label/Medium).
 * Enter or comma adds a tag; Backspace on an empty field removes the last one.
 */
export interface TagInputProps {
    value: string[];
    onChange: (tags: string[]) => void;
    placeholder?: string;
    /** Normalise/validate before adding; return null to reject. */
    transform?: (raw: string) => string | null;
    max?: number;
    disabled?: boolean;
    invalid?: boolean;
    removeLabel?: (tag: string) => string;
    className?: string;
    id?: string;
    'aria-describedby'?: string;
}

export function TagInput({ value, onChange, placeholder, transform, max, disabled, invalid, removeLabel = (t) => `Remove ${t}`, className, id, ...rest }: TagInputProps) {
    const [draft, setDraft] = React.useState('');
    const inputRef = React.useRef<HTMLInputElement>(null);

    function add(raw: string) {
        const cleaned = raw.trim();

        if (!cleaned) {
            return;
        }

        const tag = transform ? transform(cleaned) : cleaned;

        if (!tag || value.includes(tag) || (max !== undefined && value.length >= max)) {
            setDraft('');

            return;
        }

        onChange([...value, tag]);
        setDraft('');
    }

    return (
        <div
            onClick={() => inputRef.current?.focus()}
            aria-invalid={invalid || undefined}
            data-disabled={disabled || undefined}
            className={cn(
                controlClasses,
                'flex min-h-10 cursor-text flex-wrap items-center gap-1.5 px-2 py-1.5 focus-within:border-focus focus-within:shadow-focus',
                'data-[disabled]:cursor-not-allowed data-[disabled]:border-default data-[disabled]:bg-subtle',
                className,
            )}
        >
            {value.map((tag) => (
                <span key={tag} className="inline-flex h-6 max-w-full items-center gap-1 rounded-full bg-subtle ps-2 pe-1 text-label text-primary">
                    <span className="truncate">{tag}</span>
                    {disabled ? null : (
                        <button
                            type="button"
                            aria-label={removeLabel(tag)}
                            onClick={(e) => {
                                e.stopPropagation();
                                onChange(value.filter((v) => v !== tag));
                            }}
                            className="flex size-4 items-center justify-center rounded-full text-tertiary outline-none hover:bg-muted hover:text-primary focus-visible:shadow-focus"
                        >
                            <X className="size-3" />
                        </button>
                    )}
                </span>
            ))}
            <input
                ref={inputRef}
                id={id}
                aria-describedby={rest['aria-describedby']}
                value={draft}
                disabled={disabled}
                placeholder={value.length ? undefined : placeholder}
                onChange={(e) => {
                    const v = e.target.value;

                    if (v.endsWith(',')) {
                        add(v.slice(0, -1));
                    } else {
                        setDraft(v);
                    }
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        add(draft);
                    } else if (e.key === 'Backspace' && !draft && value.length) {
                        onChange(value.slice(0, -1));
                    }
                }}
                onBlur={() => add(draft)}
                onPaste={(e) => {
                    const text = e.clipboardData.getData('text');

                    if (text.includes(',') || text.includes('\n')) {
                        e.preventDefault();
                        const parts = text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
                        const next = [...value];

                        for (const p of parts) {
                            const tag = transform ? transform(p) : p;

                            if (tag && !next.includes(tag) && (max === undefined || next.length < max)) {
                                next.push(tag);
                            }
                        }

                        onChange(next);
                    }
                }}
                className="h-7 min-w-24 flex-1 bg-transparent px-1 text-body text-primary outline-none placeholder:text-tertiary disabled:cursor-not-allowed"
            />
        </div>
    );
}
