import { Head, Link } from '@inertiajs/react';
import {
    CalendarDays,
    Download,
    Info,
    Plus,
    TrendingDown,
    TrendingUp,
    Zap,
    Receipt,
} from 'lucide-react';
import type {
    BillingSummary,
    LedgerEntry,
    ResourcePage,
} from '@/components/billing/types';
import {
    BillingTabs,
    billingLayout,
    FilterChip,
    setQuery,
    StatTile,
} from '@/components/billing/ui';
import { Badge } from '@/components/ui/badge';
import type { BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useT } from '@/i18n';
import { formatBDT, formatDate, formatNumber, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { topUp } from '@/routes/billing';
import { exportMethod as ledgerExport } from '@/routes/billing/ledger';

type Props = {
    summary: BillingSummary;
    entries: ResourcePage<LedgerEntry>;
    counts: Record<string, number>;
    month: { added: number; spent: number };
    filters: { type: string | null };
};

const TYPE_TONE: Record<LedgerEntry['type'], BadgeTone> = {
    topup: 'success',
    usage: 'neutral',
    voice: 'neutral',
    adjustment: 'info',
    plan_grant: 'brand',
    expiry_check: 'neutral',
};

const TYPES: LedgerEntry['type'][] = [
    'topup',
    'usage',
    'voice',
    'adjustment',
    'plan_grant',
];

/** Credit ledger — Figma 34:113919: balance KPIs, type chips, ledger table, rules footer. */
export default function BillingLedger({
    summary,
    entries,
    counts,
    month,
    filters,
}: Props) {
    const t = useT();
    const total = Object.values(counts).reduce((a, b) => a + Number(b), 0);
    const { current_page, last_page, from, to, total: shown } = entries.meta;
    // Value of the balance at the 2,500-pack rate (৳0.40 / reply).
    const value = Math.round(summary.credits * 40);

    return (
        <div className="flex flex-col gap-6">
            <Head title={t('billing.ledger.title')} />
            <PageHeader
                title={t('billing.ledger.title')}
                description={t('billing.ledger.description')}
                actions={
                    <>
                        <Button
                            asChild
                            variant="secondary"
                            leadingIcon={<Download />}
                        >
                            <a href={ledgerExport.url()}>
                                {t('billing.actions.csv_export')}
                            </a>
                        </Button>
                        <Button asChild leadingIcon={<Plus />}>
                            <Link href={topUp.url()}>
                                {t('billing.actions.topup_short')}
                            </Link>
                        </Button>
                    </>
                }
            >
                <BillingTabs />
            </PageHeader>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatTile
                    label={
                        <Label
                            icon={<Zap />}
                            text={t('billing.ledger.balance')}
                        />
                    }
                    value={formatNumber(summary.credits)}
                    note={t('billing.ledger.balance_note', {
                        value: formatBDT(value),
                    })}
                />
                <StatTile
                    label={
                        <Label
                            icon={<TrendingUp />}
                            text={t('billing.ledger.added')}
                        />
                    }
                    value={`+${formatNumber(month.added)}`}
                    tone="success"
                    note={t('billing.ledger.added_note')}
                />
                <StatTile
                    label={
                        <Label
                            icon={<TrendingDown />}
                            text={t('billing.ledger.spent')}
                        />
                    }
                    value={formatNumber(month.spent)}
                    note={t('billing.ledger.spent_note')}
                />
                <StatTile
                    label={
                        <Label
                            icon={<CalendarDays />}
                            text={t('billing.ledger.quota_left')}
                        />
                    }
                    value={formatNumber(summary.plan_replies_left)}
                    note={t('billing.ledger.quota_note', {
                        date: formatDate(
                            summary.subscription.current_period_end,
                            undefined,
                            { withYear: false },
                        ),
                    })}
                />
            </div>

            <div className="-mx-1 scrollbar-none flex gap-2 overflow-x-auto px-1">
                <FilterChip
                    active={!filters.type}
                    label={t('billing.ledger.all')}
                    count={total}
                    onClick={() => setQuery('type', null)}
                />
                {TYPES.map((type) => (
                    <FilterChip
                        key={type}
                        active={filters.type === type}
                        label={t(`billing.ledger.types.${type}`)}
                        count={Number(counts[type] ?? 0)}
                        onClick={() => setQuery('type', type)}
                    />
                ))}
            </div>

            {entries.data.length === 0 ? (
                <Card>
                    <EmptyState
                        icon={<Receipt />}
                        title={t('billing.ledger.empty_title')}
                        description={t('billing.ledger.empty_body')}
                    />
                </Card>
            ) : (
                <TableContainer>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {t('billing.ledger.date')}
                                </TableHead>
                                <TableHead className="hidden md:table-cell">
                                    {t('billing.ledger.type')}
                                </TableHead>
                                <TableHead>
                                    {t('billing.ledger.details')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('billing.ledger.change')}
                                </TableHead>
                                <TableHead
                                    align="end"
                                    className="hidden sm:table-cell"
                                >
                                    {t('billing.ledger.balance_col')}
                                </TableHead>
                                <TableHead
                                    align="end"
                                    className="hidden lg:table-cell"
                                >
                                    {t('billing.ledger.reference')}
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {entries.data.map((e) => (
                                <TableRow key={e.id}>
                                    <TableCell>
                                        <span className="flex flex-col whitespace-nowrap">
                                            <span className="text-body-sm text-primary">
                                                {formatDate(e.occurred_at)}
                                            </span>
                                            <span className="text-caption text-secondary">
                                                {formatTime(e.occurred_at)}
                                            </span>
                                        </span>
                                    </TableCell>
                                    <TableCell className="hidden md:table-cell">
                                        <Badge
                                            tone={TYPE_TONE[e.type]}
                                            size="sm"
                                        >
                                            {t(
                                                `billing.ledger.types.${e.type}`,
                                            )}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="max-w-[26rem] text-body-sm text-primary">
                                        {e.description}
                                    </TableCell>
                                    <TableCell
                                        align="end"
                                        className={cn(
                                            'text-label tabular',
                                            e.delta > 0
                                                ? 'text-success-text'
                                                : 'text-primary',
                                        )}
                                    >
                                        {e.delta > 0
                                            ? '+'
                                            : e.delta < 0
                                              ? '−'
                                              : ''}
                                        {formatNumber(Math.abs(e.delta))}
                                    </TableCell>
                                    <TableCell
                                        align="end"
                                        className="hidden text-body-sm tabular sm:table-cell"
                                    >
                                        {formatNumber(e.balance_after)}
                                    </TableCell>
                                    <TableCell
                                        align="end"
                                        className="hidden font-mono text-caption text-secondary lg:table-cell"
                                    >
                                        {e.reference}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    {last_page > 1 || shown > 0 ? (
                        <div className="border-t border-default px-4 py-3">
                            <Pagination
                                page={current_page}
                                pageCount={last_page}
                                formatNumber={(n) => formatNumber(n)}
                                summary={t('billing.ledger.showing', {
                                    from: from ?? 0,
                                    to: to ?? 0,
                                    total: shown,
                                })}
                                onPageChange={(p) => setQuery('page', p)}
                            />
                        </div>
                    ) : null}
                </TableContainer>
            )}

            <p className="flex items-start gap-2 rounded-md bg-subtle px-4 py-3 text-body-sm text-secondary">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                {t('billing.ledger.footer')}
            </p>
        </div>
    );
}

function Label({ icon, text }: { icon: React.ReactNode; text: string }) {
    return (
        <span className="flex items-center gap-2 [&_svg]:size-4">
            {icon}
            {text}
        </span>
    );
}

BillingLedger.layout = billingLayout('billing.tabs.ledger');
