import { router } from '@inertiajs/react';
import { Pagination } from '@/components/ui/pagination';
import { useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import type { Paginated } from './types';

/** Numbered pagination for Inertia lists ("৪২টির মধ্যে ১–১০"). */
export function ListPagination({
    page,
    only,
}: {
    page: Paginated<unknown>;
    only?: string[];
}) {
    const t = useT();
    const { current_page, last_page, total, from, to } = page.meta;

    if (total === 0) {
        return null;
    }

    return (
        <Pagination
            page={current_page}
            pageCount={last_page}
            formatNumber={(n) => formatNumber(n)}
            previousLabel={t('core.common.previous')}
            nextLabel={t('core.common.next')}
            summary={t('commerce.common.showing', {
                total: formatNumber(total),
                from: formatNumber(from ?? 0),
                to: formatNumber(to ?? 0),
            })}
            onPageChange={(p) => {
                const url = new URL(window.location.href);
                url.searchParams.set('page', String(p));
                router.get(
                    url.pathname + url.search,
                    {},
                    { preserveScroll: true, preserveState: true, only },
                );
            }}
        />
    );
}
