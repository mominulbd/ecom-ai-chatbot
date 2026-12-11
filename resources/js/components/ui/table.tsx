import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Checkbox } from './checkbox';

/**
 * Table — Figma Table Header 13:578 / Table Row 13:716.
 * Header: 40px, bg/subtle, bottom border/default, padding 0 16, Overline labels in text/secondary.
 * Row: 60px, bg/surface, hover bg/hover, selected brand/primary-subtle, bottom border/default.
 * Wrap in <TableContainer> for the card frame (border + radius 12 + horizontal scroll).
 */
export function TableContainer({ className, ...props }: React.ComponentProps<'div'>) {
    return <div className={cn('relative w-full overflow-x-auto rounded-lg border border-default bg-surface', className)} {...props} />;
}

export function Table({ className, ...props }: React.ComponentProps<'table'>) {
    return <table className={cn('w-full caption-bottom border-collapse text-body', className)} {...props} />;
}

export function TableHeader({ className, ...props }: React.ComponentProps<'thead'>) {
    return <thead className={cn('bg-subtle [&_tr]:h-10 [&_tr]:border-b [&_tr]:border-default [&_tr]:hover:bg-transparent', className)} {...props} />;
}

export function TableBody({ className, ...props }: React.ComponentProps<'tbody'>) {
    return <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />;
}

export function TableFooter({ className, ...props }: React.ComponentProps<'tfoot'>) {
    return <tfoot className={cn('border-t border-default bg-subtle text-label-lg', className)} {...props} />;
}

export function TableRow({ className, selected, ...props }: React.ComponentProps<'tr'> & { selected?: boolean }) {
    return (
        <tr
            data-state={selected ? 'selected' : undefined}
            aria-selected={selected || undefined}
            className={cn(
                'h-[60px] border-b border-default transition-colors hover:bg-hover data-[state=selected]:bg-brand-subtle',
                className,
            )}
            {...props}
        />
    );
}

export type SortDirection = 'asc' | 'desc' | null;

export interface TableHeadProps extends Omit<React.ComponentProps<'th'>, 'align'> {
    /** Enables the sortable header button. */
    sortable?: boolean;
    sortDirection?: SortDirection;
    onSort?: () => void;
    align?: 'start' | 'end' | 'center';
}

export function TableHead({ className, sortable, sortDirection = null, onSort, align = 'start', children, ...props }: TableHeadProps) {
    const content = sortable ? (
        <button
            type="button"
            onClick={onSort}
            className={cn(
                '-mx-1 inline-flex items-center gap-1 rounded-xs px-1 outline-none hover:text-primary focus-visible:shadow-focus',
                sortDirection && 'text-primary',
            )}
        >
            {children}
            {sortDirection === 'asc' ? (
                <ArrowUp className="size-3.5" aria-hidden />
            ) : sortDirection === 'desc' ? (
                <ArrowDown className="size-3.5" aria-hidden />
            ) : (
                <ChevronsUpDown className="size-3.5 opacity-60" aria-hidden />
            )}
        </button>
    ) : (
        children
    );

    return (
        <th
            aria-sort={sortDirection === 'asc' ? 'ascending' : sortDirection === 'desc' ? 'descending' : undefined}
            className={cn(
                'px-4 text-overline text-overline-case whitespace-nowrap text-secondary first:ps-4 last:pe-4',
                align === 'end' ? 'text-end' : align === 'center' ? 'text-center' : 'text-start',
                className,
            )}
            {...props}
        >
            {content}
        </th>
    );
}

export function TableCell({ className, align = 'start', ...props }: Omit<React.ComponentProps<'td'>, 'align'> & { align?: 'start' | 'end' | 'center' }) {
    return (
        <td
            className={cn(
                'px-4 align-middle text-primary',
                align === 'end' ? 'text-end tabular' : align === 'center' ? 'text-center' : 'text-start',
                className,
            )}
            {...props}
        />
    );
}

/** 40px selection cell with a checkbox (header: pass `checked` = true | false | 'indeterminate'). */
export function TableSelectCell({
    as = 'td',
    checked,
    onCheckedChange,
    label,
}: {
    as?: 'td' | 'th';
    checked: boolean | 'indeterminate';
    onCheckedChange: (checked: boolean) => void;
    label: string;
}) {
    const Comp = as;

    return (
        <Comp className="w-10 ps-4 pe-0">
            <span className="flex items-center">
                <Checkbox checked={checked} onCheckedChange={(v) => onCheckedChange(v === true)} aria-label={label} />
            </span>
        </Comp>
    );
}

export function TableCaption({ className, ...props }: React.ComponentProps<'caption'>) {
    return <caption className={cn('mt-4 text-body-sm text-secondary', className)} {...props} />;
}

/** Row selection helper: `const sel = useRowSelection(ids)`. */
export function useRowSelection<T extends string | number>(ids: readonly T[]) {
    const [selected, setSelected] = React.useState<Set<T>>(() => new Set());
    const all = ids.length > 0 && ids.every((id) => selected.has(id));
    const some = !all && ids.some((id) => selected.has(id));

    return {
        selected,
        isSelected: (id: T) => selected.has(id),
        toggle: (id: T, on?: boolean) =>
            setSelected((prev) => {
                const next = new Set(prev);
                const value = on ?? !next.has(id);

                if (value) {
                    next.add(id);
                } else {
                    next.delete(id);
                }

                return next;
            }),
        toggleAll: (on: boolean) => setSelected(on ? new Set(ids) : new Set()),
        clear: () => setSelected(new Set()),
        headerState: (all ? true : some ? 'indeterminate' : false) as boolean | 'indeterminate',
        count: selected.size,
    };
}
