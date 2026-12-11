import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
import * as React from 'react';
import type { CommerceSettings, Order } from '@/components/commerce/types';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { t as translate, useT } from '@/i18n';
import { formatBDT, formatDate, formatNumber } from '@/lib/format';
import { index, show } from '@/routes/commerce/orders';

type Wrapped<T> = { data: T } | T;
type Props = {
    order: Wrapped<Order>;
    settings: Wrapped<CommerceSettings>;
    seller: { name: string; phone: string | null; logo_url: string | null };
};

function unwrap<T>(v: Wrapped<T>): T {
    return v && typeof v === 'object' && 'data' in (v as object)
        ? (v as { data: T }).data
        : (v as T);
}

/** Printable invoice (A4 / A5). Only the sheet prints; the app chrome is hidden by the print stylesheet. */
export default function OrderInvoice(props: Props) {
    const t = useT();
    const order = unwrap(props.order);
    const settings = unwrap(props.settings);
    const [size, setSize] = React.useState<'a4' | 'a5'>(
        settings.invoice_size ?? 'a4',
    );
    const number = `${settings.order_prefix ?? ''}${order.number}`;

    return (
        <>
            <Head
                title={`${t('commerce.invoice.title')} ${order.display_number}`}
            />
            <style>{`@page { size: ${size.toUpperCase()}; margin: 12mm; }
@media print {
  body * { visibility: hidden !important; }
  #invoice-sheet, #invoice-sheet * { visibility: visible !important; }
  #invoice-sheet { position: absolute; inset: 0 auto auto 0; width: 100%; box-shadow: none !important; border: 0 !important; margin: 0 !important; padding: 0 !important; }
}`}</style>
            <div className="mx-auto flex w-full max-w-[820px] flex-col gap-4">
                <div className="flex flex-wrap items-center gap-3 print:hidden">
                    <Button variant="secondary" asChild>
                        <Link href={show(order.id).url}>
                            <ArrowLeft className="rtl:rotate-180" />
                            {t('commerce.common.back')}
                        </Link>
                    </Button>
                    <SegmentedControl
                        className="ms-auto"
                        label={t('commerce.invoice.size')}
                        value={size}
                        onValueChange={setSize}
                        options={[
                            { value: 'a4', label: 'A4' },
                            { value: 'a5', label: 'A5' },
                        ]}
                    />
                    <Button
                        leadingIcon={<Printer />}
                        onClick={() => window.print()}
                    >
                        {t('commerce.invoice.print')}
                    </Button>
                </div>

                <article
                    id="invoice-sheet"
                    className={`mx-auto w-full rounded-lg border border-default bg-white p-8 text-[#111827] shadow-sm ${size === 'a5' ? 'max-w-[560px] text-[12px]' : 'max-w-[794px] text-[13px]'}`}
                >
                    <header className="flex items-start justify-between gap-6 border-b border-[#e5e7eb] pb-5">
                        <div className="flex items-center gap-3">
                            {props.seller.logo_url ? (
                                <img
                                    src={props.seller.logo_url}
                                    alt=""
                                    className="size-12 rounded-md object-cover"
                                />
                            ) : null}
                            <div>
                                <div className="text-[18px] font-semibold">
                                    {props.seller.name}
                                </div>
                                {props.seller.phone ? (
                                    <div className="text-[#6b7280]">
                                        {props.seller.phone}
                                    </div>
                                ) : null}
                            </div>
                        </div>
                        <div className="text-end">
                            <div className="text-[20px] font-semibold tracking-wide">
                                {t('commerce.invoice.title')}
                            </div>
                            <div className="text-[#6b7280]">#{number}</div>
                            <div className="text-[#6b7280]">
                                {formatDate(order.created_at)}
                            </div>
                        </div>
                    </header>

                    <section className="grid grid-cols-2 gap-6 py-5">
                        <div>
                            <div className="mb-1 text-[11px] font-semibold tracking-wide text-[#6b7280] uppercase">
                                {t('commerce.invoice.bill_to')}
                            </div>
                            <div className="font-semibold">
                                {order.customer.name}
                            </div>
                            <div>{order.customer.phone_local}</div>
                            <div className="text-[#374151]">
                                {order.customer.address}
                            </div>
                            <div className="text-[#374151]">
                                {[
                                    order.customer.area_label,
                                    order.customer.district_label,
                                ]
                                    .filter(Boolean)
                                    .join(', ')}
                            </div>
                        </div>
                        <div className="text-end">
                            <div className="mb-1 text-[11px] font-semibold tracking-wide text-[#6b7280] uppercase">
                                {t('commerce.invoice.payment')}
                            </div>
                            <div>
                                {t(
                                    `commerce.orders.payment_method.${order.payment_method}`,
                                )}
                            </div>
                            <div>
                                {t(
                                    `commerce.payment_status.${order.payment_status}`,
                                )}
                            </div>
                            {order.delivery_zone ? (
                                <div className="text-[#374151]">
                                    {order.delivery_zone.name}
                                </div>
                            ) : null}
                        </div>
                    </section>

                    <table className="w-full border-collapse">
                        <thead>
                            <tr className="border-y border-[#e5e7eb] text-start text-[11px] tracking-wide text-[#6b7280] uppercase">
                                <th className="py-2 text-start font-semibold">
                                    {t('commerce.invoice.item')}
                                </th>
                                <th className="py-2 text-end font-semibold">
                                    {t('commerce.invoice.qty')}
                                </th>
                                <th className="py-2 text-end font-semibold">
                                    {t('commerce.invoice.price')}
                                </th>
                                <th className="py-2 text-end font-semibold">
                                    {t('commerce.invoice.amount')}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {(order.items ?? []).map((it) => (
                                <tr
                                    key={it.id}
                                    className="border-b border-[#f3f4f6] align-top"
                                >
                                    <td className="py-2">
                                        <div className="font-medium">
                                            {it.product_name}
                                        </div>
                                        <div className="text-[#6b7280]">
                                            {[it.variant_title, it.sku]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </div>
                                    </td>
                                    <td className="py-2 text-end tabular-nums">
                                        {formatNumber(it.quantity)}
                                    </td>
                                    <td className="py-2 text-end tabular-nums">
                                        {formatBDT(it.unit_price_minor)}
                                    </td>
                                    <td className="py-2 text-end tabular-nums">
                                        {formatBDT(it.line_total_minor)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    <dl className="ms-auto mt-4 flex w-64 flex-col gap-1.5">
                        <Line
                            label={t('commerce.orders.subtotal')}
                            value={formatBDT(order.subtotal_minor)}
                        />
                        <Line
                            label={t('commerce.orders.delivery_charge')}
                            value={formatBDT(order.delivery_charge_minor)}
                        />
                        {order.discount_minor > 0 ? (
                            <Line
                                label={t('commerce.orders.discount')}
                                value={`−${formatBDT(order.discount_minor)}`}
                            />
                        ) : null}
                        <div className="mt-1 flex justify-between border-t border-[#111827] pt-2 text-[15px] font-semibold">
                            <dt>{t('commerce.orders.total')}</dt>
                            <dd className="tabular-nums">
                                {formatBDT(order.total_minor)}
                            </dd>
                        </div>
                        <div className="flex justify-between rounded-md bg-[#f3f4f6] px-2 py-1.5 font-semibold">
                            <dt>{t('commerce.orders.cod_collect')}</dt>
                            <dd className="tabular-nums">
                                {formatBDT(order.cod_amount_minor)}
                            </dd>
                        </div>
                    </dl>

                    {order.note ? (
                        <p className="mt-6 rounded-md border border-[#e5e7eb] p-3 text-[#374151]">
                            {order.note}
                        </p>
                    ) : null}
                    <footer className="mt-8 border-t border-[#e5e7eb] pt-3 text-center text-[11px] text-[#6b7280]">
                        {t('commerce.invoice.thanks', {
                            days: formatNumber(
                                settings.return_window_days ?? 0,
                            ),
                        })}
                    </footer>
                </article>
            </div>
        </>
    );
}

function Line({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex justify-between">
            <dt className="text-[#6b7280]">{label}</dt>
            <dd className="tabular-nums">{value}</dd>
        </div>
    );
}

OrderInvoice.layout = (props: Props) => ({
    breadcrumbs: [
        { label: translate('commerce.nav.orders'), href: index().url },
        {
            label: unwrap(props.order).display_number,
            href: show(unwrap(props.order).id).url,
        },
        { label: translate('commerce.invoice.title') },
    ],
});
