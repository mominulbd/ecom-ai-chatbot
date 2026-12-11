import { ChevronLeft, ChevronRight } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';

/**
 * Pagination — Figma Pagination/Page 15:740 + Pagination 15:742. Pages are 32px squares (radius 8,
 * Label/Medium, text/secondary); active = brand/primary-subtle + brand/primary-text; hover bg/hover.
 * Summary (Body/Small, text/secondary) on the left. API lists use cursors, so prefer <LoadMore> there.
 */
function pageList(page: number, total: number): (number | 'gap')[] {
    if (total <= 7) {
        return Array.from({ length: total }, (_, i) => i + 1);
    }

    const out: (number | 'gap')[] = [1];
    const start = Math.max(2, page - 1);
    const end = Math.min(total - 1, page + 1);

    if (start > 2) {
        out.push('gap');
    }

    for (let i = start; i <= end; i++) {
        out.push(i);
    }

    if (end < total - 1) {
        out.push('gap');
    }

    out.push(total);

    return out;
}

export interface PaginationProps {
    page: number;
    pageCount: number;
    onPageChange: (page: number) => void;
    summary?: React.ReactNode;
    /** Localise page numbers (Bangla digits). */
    formatNumber?: (n: number) => React.ReactNode;
    previousLabel?: string;
    nextLabel?: string;
    label?: string;
    className?: string;
}

export function Pagination({
    page,
    pageCount,
    onPageChange,
    summary,
    formatNumber = (n) => n,
    previousLabel = 'Previous',
    nextLabel = 'Next',
    label = 'Pagination',
    className,
}: PaginationProps) {
    return (
        <nav aria-label={label} className={cn('flex items-center justify-between gap-4', className)}>
            <div className="text-body-sm text-secondary">{summary}</div>
            <div className="flex items-center gap-1">
                <button
                    type="button"
                    aria-label={previousLabel}
                    disabled={page <= 1}
                    onClick={() => onPageChange(page - 1)}
                    className="flex size-8 items-center justify-center rounded-md text-secondary outline-none hover:bg-hover focus-visible:shadow-focus disabled:pointer-events-none disabled:text-disabled"
                >
                    <ChevronLeft className="size-4 rtl:rotate-180" />
                </button>
                {pageList(page, pageCount).map((p, i) =>
                    p === 'gap' ? (
                        <span key={`gap-${i}`} className="flex size-8 items-center justify-center text-label text-tertiary">
                            …
                        </span>
                    ) : (
                        <button
                            key={p}
                            type="button"
                            aria-current={p === page ? 'page' : undefined}
                            onClick={() => onPageChange(p)}
                            className={cn(
                                'flex size-8 items-center justify-center rounded-md text-label tabular outline-none focus-visible:shadow-focus',
                                p === page ? 'bg-brand-subtle text-brand-text' : 'text-secondary hover:bg-hover',
                            )}
                        >
                            {formatNumber(p)}
                        </button>
                    ),
                )}
                <button
                    type="button"
                    aria-label={nextLabel}
                    disabled={page >= pageCount}
                    onClick={() => onPageChange(page + 1)}
                    className="flex size-8 items-center justify-center rounded-md text-secondary outline-none hover:bg-hover focus-visible:shadow-focus disabled:pointer-events-none disabled:text-disabled"
                >
                    <ChevronRight className="size-4 rtl:rotate-180" />
                </button>
            </div>
        </nav>
    );
}

/**
 * Load more for cursor-paginated lists (`cursorPaginate()` + Inertia `router.reload({ only, data: { cursor } })`
 * or `<WhenVisible>` / infinite scroll). Renders nothing when there is no next page.
 */
export function LoadMore({ hasMore, loading, onLoadMore, children, className }: { hasMore: boolean; loading?: boolean; onLoadMore: () => void; children: React.ReactNode; className?: string }) {
    if (!hasMore) {
        return null;
    }

    return (
        <div className={cn('flex justify-center py-4', className)}>
            <Button variant="secondary" size="sm" onClick={onLoadMore} loading={loading}>
                {children}
            </Button>
        </div>
    );
}
