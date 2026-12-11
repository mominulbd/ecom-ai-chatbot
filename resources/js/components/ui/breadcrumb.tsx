import { Link } from '@inertiajs/react';
import { ChevronRight } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';
import type { BreadcrumbItem } from '@/types';

/**
 * Breadcrumb — Figma 15:704: Label/Medium, gap 8, 14px chevron-right (text/tertiary); links text/secondary
 * (hover text/primary); current page text/primary.
 */
export function Breadcrumbs({ items, className, label = 'Breadcrumb' }: { items: BreadcrumbItem[]; className?: string; label?: string }) {
    if (!items.length) {
        return null;
    }

    return (
        <nav aria-label={label} className={cn('min-w-0', className)}>
            <ol className="flex min-w-0 items-center gap-2 text-label">
                {items.map((item, i) => {
                    const last = i === items.length - 1;

                    return (
                        <React.Fragment key={i}>
                            <li className={cn('min-w-0', !last && 'hidden shrink-0 sm:block', last && 'truncate')}>
                                {last || !item.href ? (
                                    <span aria-current={last ? 'page' : undefined} className={cn('truncate', last ? 'text-primary' : 'text-secondary')}>
                                        {item.label}
                                    </span>
                                ) : (
                                    <Link href={item.href} className="rounded-xs text-secondary outline-none hover:text-primary focus-visible:shadow-focus">
                                        {item.label}
                                    </Link>
                                )}
                            </li>
                            {!last ? (
                                <li aria-hidden className="hidden shrink-0 text-tertiary sm:block">
                                    <ChevronRight className="size-3.5 rtl:rotate-180" />
                                </li>
                            ) : null}
                        </React.Fragment>
                    );
                })}
            </ol>
        </nav>
    );
}
