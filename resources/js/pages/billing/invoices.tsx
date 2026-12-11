import { Head, Link } from '@inertiajs/react';
import { CreditCard, FileText, Info, Pencil, ShieldCheck } from 'lucide-react';
import * as React from 'react';
import { TaxDetailsDialog } from '@/components/billing/tax-details-dialog';
import type {
    BillingSummary,
    Invoice,
    ResourcePage,
} from '@/components/billing/types';
import {
    BillingTabs,
    billingLayout,
    FilterChip,
    PaymentStatusBadge,
    setQuery,
    StatTile,
} from '@/components/billing/ui';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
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
import {
    formatBDT,
    formatDate,
    formatNumber,
    localizeDigits,
} from '@/lib/format';
import { show as invoiceShow } from '@/routes/billing/invoices';

type Props = {
    summary: BillingSummary;
    invoices: ResourcePage<Invoice>;
    counts: Record<string, number>;
    totals: {
        paid_minor: number;
        vat_minor: number;
        paid_count: number;
        failed_count: number;
        refunded_minor: number;
        refunded_count: number;
    };
    years: number[];
    filters: { year: number; status: string | null };
};

/** Invoices & receipts — Figma 34:114610: tax info strip, yearly totals, status chips + year select, invoice table. */
export default function BillingInvoices({
    summary,
    invoices,
    counts,
    totals,
    years,
    filters,
}: Props) {
    const t = useT();
    const [editing, setEditing] = React.useState(false);
    const details = summary.subscription.billing_details;
    const all = Object.values(counts).reduce((a, b) => a + Number(b), 0);
    const { current_page, last_page, from, to, total } = invoices.meta;
    const taxLine = [
        details.name,
        details.bin ? `BIN ${details.bin}` : null,
        details.address,
    ]
        .filter(Boolean)
        .join(' · ');

    return (
        <div className="flex flex-col gap-6">
            <Head title={t('billing.invoices.title')} />
            <PageHeader
                title={t('billing.invoices.title')}
                description={t('billing.invoices.description')}
            >
                <BillingTabs />
            </PageHeader>

            <div className="flex flex-col gap-3 rounded-lg bg-brand-subtle/60 p-5 sm:flex-row sm:items-center">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-surface text-brand-text">
                    <FileText className="size-5" aria-hidden />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-label-lg text-primary">
                        {t('billing.invoices.tax_info')}
                    </span>
                    <span className="text-body-sm text-secondary">
                        {taxLine || t('billing.invoices.tax_missing')}
                    </span>
                </div>
                <Button
                    variant="secondary"
                    size="sm"
                    leadingIcon={<Pencil />}
                    onClick={() => setEditing(true)}
                >
                    {t('billing.actions.edit')}
                </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatTile
                    label={
                        <Label
                            icon={<CreditCard />}
                            text={t('billing.invoices.paid_this_year')}
                        />
                    }
                    value={formatBDT(totals.paid_minor)}
                    note={t('billing.invoices.paid_note', {
                        year: localizeDigits(String(filters.year)),
                        count: totals.paid_count,
                    })}
                />
                <StatTile
                    label={
                        <Label
                            icon={<FileText />}
                            text={t('billing.invoices.vat_included')}
                        />
                    }
                    value={formatBDT(totals.vat_minor)}
                    note={t('billing.invoices.vat_note')}
                />
                <StatTile
                    label={
                        <Label
                            icon={<Info />}
                            text={t('billing.invoices.failed')}
                        />
                    }
                    value={formatNumber(totals.failed_count)}
                    note={t('billing.invoices.failed_note')}
                />
                <StatTile
                    label={
                        <Label
                            icon={<ShieldCheck />}
                            text={t('billing.invoices.refunds')}
                        />
                    }
                    value={formatBDT(totals.refunded_minor)}
                    note={t('billing.invoices.refunds_note', {
                        count: totals.refunded_count,
                    })}
                />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="-mx-1 scrollbar-none flex gap-2 overflow-x-auto px-1">
                    <FilterChip
                        active={!filters.status}
                        label={t('billing.invoices.all')}
                        count={all}
                        onClick={() => setQuery('status', null)}
                    />
                    {(['paid', 'failed', 'refunded'] as const).map((s) => (
                        <FilterChip
                            key={s}
                            active={filters.status === s}
                            label={t(`billing.payment_status.${s}`)}
                            count={Number(counts[s] ?? 0)}
                            onClick={() => setQuery('status', s)}
                        />
                    ))}
                </div>
                <Select
                    value={String(filters.year)}
                    onValueChange={(y) => setQuery('year', y)}
                >
                    <SelectTrigger
                        className="w-full sm:w-36"
                        aria-label={t('billing.invoices.date')}
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {years.map((y) => (
                            <SelectItem key={y} value={String(y)}>
                                {localizeDigits(String(y))}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {invoices.data.length === 0 ? (
                <Card>
                    <EmptyState
                        icon={<FileText />}
                        title={t('billing.invoices.empty_title')}
                        description={t('billing.invoices.empty_body')}
                    />
                </Card>
            ) : (
                <TableContainer>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {t('billing.invoices.number')}
                                </TableHead>
                                <TableHead>
                                    {t('billing.invoices.details')}
                                </TableHead>
                                <TableHead className="hidden md:table-cell">
                                    {t('billing.invoices.date')}
                                </TableHead>
                                <TableHead className="hidden lg:table-cell">
                                    {t('billing.invoices.method')}
                                </TableHead>
                                <TableHead
                                    align="end"
                                    className="hidden xl:table-cell"
                                >
                                    {t('billing.invoices.ex_vat')}
                                </TableHead>
                                <TableHead
                                    align="end"
                                    className="hidden xl:table-cell"
                                >
                                    {t('billing.invoices.vat')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('billing.invoices.total')}
                                </TableHead>
                                <TableHead>
                                    {t('billing.invoices.status')}
                                </TableHead>
                                <TableHead className="w-10">
                                    <span className="sr-only">
                                        {t('billing.invoices.download')}
                                    </span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {invoices.data.map((inv) => (
                                <TableRow key={inv.id}>
                                    <TableCell className="font-mono text-body-sm whitespace-nowrap">
                                        {inv.number}
                                    </TableCell>
                                    <TableCell className="max-w-[14rem] text-body-sm">
                                        {inv.description}
                                    </TableCell>
                                    <TableCell className="hidden whitespace-nowrap md:table-cell">
                                        {formatDate(inv.issued_at)}
                                    </TableCell>
                                    <TableCell className="hidden lg:table-cell">
                                        {inv.payment?.payer_label ??
                                            inv.payment?.method ??
                                            '—'}
                                    </TableCell>
                                    <TableCell
                                        align="end"
                                        className="hidden tabular xl:table-cell"
                                    >
                                        {formatBDT(inv.subtotal_minor)}
                                    </TableCell>
                                    <TableCell
                                        align="end"
                                        className="hidden text-secondary tabular xl:table-cell"
                                    >
                                        {formatBDT(inv.vat_minor)}
                                    </TableCell>
                                    <TableCell
                                        align="end"
                                        className="text-label tabular"
                                    >
                                        {formatBDT(inv.total_minor)}
                                    </TableCell>
                                    <TableCell>
                                        <PaymentStatusBadge
                                            status={inv.status}
                                        />
                                    </TableCell>
                                    <TableCell>
                                        {inv.status === 'failed' ? (
                                            <span className="text-tertiary">
                                                —
                                            </span>
                                        ) : (
                                            <Link
                                                href={invoiceShow.url(inv.id)}
                                                className="inline-flex text-secondary hover:text-primary"
                                                aria-label={t(
                                                    'billing.invoices.download',
                                                )}
                                            >
                                                <FileText className="size-4" />
                                            </Link>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <div className="flex flex-col gap-2 border-t border-default px-4 py-3 text-caption text-secondary sm:flex-row sm:items-center sm:justify-between">
                        <span>{t('billing.invoices.footer')}</span>
                        {last_page > 1 ? (
                            <Pagination
                                page={current_page}
                                pageCount={last_page}
                                formatNumber={(n) => formatNumber(n)}
                                summary={t('billing.invoices.range', {
                                    from: from ?? 0,
                                    to: to ?? 0,
                                    total,
                                })}
                                onPageChange={(p) => setQuery('page', p)}
                            />
                        ) : (
                            <span>
                                {t('billing.invoices.range', {
                                    from: from ?? 0,
                                    to: to ?? 0,
                                    total,
                                })}
                            </span>
                        )}
                    </div>
                </TableContainer>
            )}

            <TaxDetailsDialog
                open={editing}
                onOpenChange={setEditing}
                details={details}
            />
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

BillingInvoices.layout = billingLayout('billing.tabs.invoices');
