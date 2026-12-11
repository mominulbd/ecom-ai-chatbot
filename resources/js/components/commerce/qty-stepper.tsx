import { Minus, Plus } from 'lucide-react';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

/** − value + stepper (Figma inventory/order rows). */
export function QtyStepper({
    value,
    onChange,
    min = 0,
    max,
    label,
    className,
}: {
    value: number;
    onChange: (v: number) => void;
    min?: number;
    max?: number;
    label: string;
    className?: string;
}) {
    return (
        <div
            className={cn(
                'inline-flex h-8 items-center rounded-md border border-control bg-surface',
                className,
            )}
            role="group"
            aria-label={label}
        >
            <button
                type="button"
                className="flex size-8 items-center justify-center text-secondary hover:text-primary disabled:text-disabled"
                onClick={() => onChange(Math.max(min, value - 1))}
                disabled={value <= min}
                aria-label="−"
            >
                <Minus className="size-4" />
            </button>
            <span className="min-w-7 text-center text-label text-primary tabular">
                {formatNumber(value)}
            </span>
            <button
                type="button"
                className="flex size-8 items-center justify-center text-secondary hover:text-primary disabled:text-disabled"
                onClick={() =>
                    onChange(
                        max === undefined
                            ? value + 1
                            : Math.min(max, value + 1),
                    )
                }
                disabled={max !== undefined && value >= max}
                aria-label="+"
            >
                <Plus className="size-4" />
            </button>
        </div>
    );
}
