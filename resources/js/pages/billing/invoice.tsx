import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, FileDown, Info } from 'lucide-react';
import type * as React from 'react';
import type { BillingSummary, Invoice } from '@/components/billing/types';
import { PaymentStatusBadge } from '@/components/billing/ui';
import { Logo } from '@/components/shell/logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useT } from '@/i18n';
import {
    formatBDT,
    formatDate,
    formatDateTime,
    formatNumber,
    formatTime,
    localizeDigits,
} from '@/lib/format';
import { index as invoicesIndex } from '@/routes/billing/invoices';
import { update as detailsUpdate } from '@/routes/billing/details';

type Props = {
    invoice: Invoice;
    summary: BillingSummary;
    amount_in_words: string;
};

/** Mushak-6.3 tax invoice — Figma 34:136937. Standalone print view: "Download PDF" uses the browser's print-to-PDF. */
export default function BillingInvoice({
    invoice,
    summary,
    amount_in_words,
}: Props) {
    const t = useT();
    const buyer = invoice.buyer;
    const seller = invoice.seller;
    const pay = invoice.payment;
    const money = (minor: number) =>
        minor % 100 === 0
            ? `${formatBDT(minor)}${localizeDigits('.00')}`
            : formatBDT(minor);
    const vatRate = `${formatNumber(invoice.vat_rate_bp / 100)}%`;

    return (
        <div className="mx-auto flex w-full max-w-[1056px] flex-col gap-4 px-4 py-6 print:max-w-none print:p-0">
            <Head title={invoice.number} />
            <div className="flex items-center justify-between gap-3 print:hidden">
                <Link
                    href={invoicesIndex.url()}
                    className="inline-flex items-center gap-1.5 text-label text-primary hover:underline"
                >
                    <ArrowLeft className="size-4" aria-hidden />
                    {t('billing.actions.back_to_invoices')}
                </Link>
                <Button
                    leadingIcon={<FileDown />}
                    onClick={() => window.print()}
                >
                    {t('billing.actions.print')}
                </Button>
            </div>

            <Card className="gap-6 p-6 shadow-md sm:p-10 print:border-0 print:shadow-none">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex flex-col gap-2">
                        <Logo />
                        <span className="text-body-sm text-secondary">
                            {seller.name}
                        </span>
                        <span className="text-body-sm text-secondary">
                            {t('billing.invoice.seller_bin', {
                                bin: seller.bin ?? '—',
                                address: seller.address ?? '',
                            })}
                        </span>
                    </div>
                    <div className="flex flex-col gap-1.5 sm:items-end">
                        <h1 className="text-h3 text-primary">
                            {t('billing.invoice.tax_invoice')}
                        </h1>
                        <Badge size="sm">Mushak-6.3</Badge>
                        <span className="font-mono text-body-sm text-primary">
                            {invoice.number}
                        </span>
                        <span className="text-caption text-secondary">
                            {t('billing.invoice.issued', {
                                date: `${formatDate(invoice.issued_at)}, ${formatTime(invoice.issued_at)}`,
                            })}
                        </span>
                    </div>
                </div>

                <div className="grid gap-6 border-t border-subtle pt-6 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                        <span className="text-caption text-secondary">
                            {t('billing.invoice.buyer')}
                        </span>
                        <span className="text-label-lg text-primary">
                            {buyer.name ??
                                summary.subscription.billing_details.name ??
                                '—'}
                        </span>
                        {buyer.email ? (
                            <span className="text-body-sm text-secondary">
                                {buyer.email}
                            </span>
                        ) : null}
                        {buyer.address ? (
                            <span className="text-body-sm text-secondary">
                                {buyer.address}
                            </span>
                        ) : null}
                        {buyer.bin ? (
                            <span className="text-body-sm text-primary">
                                {t('billing.invoice.buyer_bin', {
                                    bin: buyer.bin,
                                })}
                            </span>
                        ) : null}
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <span className="text-caption text-secondary">
                            {t('billing.invoice.payment')}
                        </span>
                        <span className="text-label-lg text-primary">
                            {pay?.payer_label ??
                                (pay?.method
                                    ? t(`billing.methods.${pay.method}`)
                                    : '—')}
                        </span>
                        {pay?.gateway_trx_id ? (
                            <span className="text-body-sm text-secondary">
                                {t('billing.invoice.trx', {
                                    trx: pay.gateway_trx_id,
                                    date: pay.paid_at
                                        ? formatDate(pay.paid_at)
                                        : '',
                                })}
                            </span>
                        ) : pay?.paid_at ? (
                            <span className="text-body-sm text-secondary">
                                {formatDateTime(pay.paid_at)}
                            </span>
                        ) : null}
                        <span>
                            <PaymentStatusBadge status={invoice.status} />
                        </span>
                    </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-default">
                    <table className="w-full min-w-[640px] text-body-sm">
                        <thead className="bg-subtle text-caption text-secondary">
                            <tr>
                                <th className="px-4 py-3 text-start font-medium">
                                    {t('billing.invoice.item')}
                                </th>
                                <th className="px-4 py-3 text-end font-medium">
                                    {t('billing.invoice.qty')}
                                </th>
                                <th className="px-4 py-3 text-end font-medium">
                                    {t('billing.invoice.unit')}
                                </th>
                                <th className="px-4 py-3 text-end font-medium">
                                    {t('billing.invoice.vat_rate')}
                                </th>
                                <th className="px-4 py-3 text-end font-medium">
                                    {t('billing.invoice.vat')}
                                </th>
                                <th className="px-4 py-3 text-end font-medium">
                                    {t('billing.invoice.line_total')}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr className="border-t border-default">
                                <td className="px-4 py-3 text-primary">
                                    {invoice.description}
                                    {invoice.period_start && invoice.period_end
                                        ? ` (${formatDate(invoice.period_start, undefined, { withYear: false })} – ${formatDate(invoice.period_end)})`
                                        : ''}
                                </td>
                                <td className="px-4 py-3 text-end tabular">
                                    {formatNumber(invoice.quantity)}
                                </td>
                                <td className="px-4 py-3 text-end tabular">
                                    {money(invoice.subtotal_minor)}
                                </td>
                                <td className="px-4 py-3 text-end tabular">
                                    {vatRate}
                                </td>
                                <td className="px-4 py-3 text-end tabular">
                                    {money(invoice.vat_minor)}
                                </td>
                                <td className="px-4 py-3 text-end text-label tabular">
                                    {money(invoice.total_minor)}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <div className="flex justify-end">
                    <dl className="flex w-full max-w-sm flex-col gap-2.5 text-body-sm">
                        <Total
                            label={t('billing.invoice.subtotal')}
                            value={money(invoice.subtotal_minor)}
                        />
                        <Total
                            label={t('billing.invoice.vat_15')}
                            value={money(invoice.vat_minor)}
                        />
                        <Total
                            label={t('billing.invoice.sd')}
                            value={money(0)}
                        />
                        <div className="flex items-center justify-between gap-3 border-t border-subtle pt-3">
                            <dt className="text-body text-primary">
                                {t('billing.invoice.grand_total')}
                            </dt>
                            <dd className="text-h4 text-primary tabular">
                                {money(invoice.total_minor)}
                            </dd>
                        </div>
                        <p className="text-caption text-secondary">
                            {t('billing.invoice.in_words', {
                                words: amount_in_words,
                            })}
                        </p>
                    </dl>
                </div>

                <p className="flex items-start gap-2 rounded-md bg-subtle px-4 py-3 text-caption text-secondary">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {t('billing.invoice.note')}
                </p>
            </Card>

            <BuyerTaxForm details={summary.subscription.billing_details} />
        </div>
    );
}

function Total({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-center justify-between gap-3">
            <dt className="text-secondary">{label}</dt>
            <dd className="text-primary tabular">{value}</dd>
        </div>
    );
}

function BuyerTaxForm({
    details,
}: {
    details: BillingSummary['subscription']['billing_details'];
}) {
    const t = useT();
    const form = useForm({
        bin: details.bin ?? '',
        name: details.name ?? '',
        address: details.address ?? '',
    });

    return (
        <Card className="gap-4 p-5 print:hidden">
            <form
                className="flex flex-col gap-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    form.patch(detailsUpdate.url(), { preserveScroll: true });
                }}
            >
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-title text-primary">
                        {t('billing.invoice.buyer_tax')}
                    </h2>
                    <span className="text-caption text-secondary">
                        {t('billing.invoice.applies_next')}
                    </span>
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                    <Field
                        label={t('billing.invoice.bin_label')}
                        hint={t('billing.invoice.bin_hint')}
                        error={form.errors.bin}
                    >
                        <Input
                            value={form.data.bin}
                            onChange={(e) =>
                                form.setData('bin', e.target.value)
                            }
                            inputMode="numeric"
                            className="tabular"
                        />
                    </Field>
                    <Field
                        label={t('billing.invoice.name_label')}
                        error={form.errors.name}
                    >
                        <Input
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                        />
                    </Field>
                    <Field
                        label={t('billing.invoice.address_label')}
                        error={form.errors.address}
                    >
                        <Input
                            value={form.data.address}
                            onChange={(e) =>
                                form.setData('address', e.target.value)
                            }
                        />
                    </Field>
                </div>
                <div className="flex justify-end gap-2">
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={() => form.reset()}
                        disabled={!form.isDirty}
                    >
                        {t('billing.actions.cancel')}
                    </Button>
                    <Button
                        type="submit"
                        loading={form.processing}
                        disabled={!form.isDirty}
                    >
                        {t('billing.actions.save')}
                    </Button>
                </div>
            </form>
        </Card>
    );
}

/** Standalone page (no app shell) so the browser prints just the invoice. */
BillingInvoice.layout = (page: React.ReactNode) => (
    <div className="min-h-screen bg-canvas print:bg-white">{page}</div>
);
