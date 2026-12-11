import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowLeft,
    Bot,
    Check,
    CheckCircle2,
    Copy,
    FileText,
    Link2,
    MessageCircle,
    MoreHorizontal,
    Package,
    Pencil,
    StickyNote,
    Truck,
    User,
    XCircle,
} from 'lucide-react';
import * as React from 'react';
import { CancelDialog } from '@/components/commerce/cancel-dialog';
import { HttpError, http } from '@/components/commerce/http';
import {
    CourierHistorySlot,
    CourierPanelSlot,
} from '@/components/commerce/courier-slots';
import {
    ConfirmationPill,
    OrderStatusBadge,
    SourceIcon,
} from '@/components/commerce/order-bits';
import { ProductThumb } from '@/components/commerce/product-thumb';
import type {
    CommerceSettings,
    CustomerSummary,
    Order,
    OrderStatus,
} from '@/components/commerce/types';
import { useOrderRealtime } from '@/components/commerce/use-order-realtime';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Stepper, type StepItem } from '@/components/ui/stepper';
import { toast } from '@/components/ui/toaster';
import { t as translate, useT } from '@/i18n';
import {
    formatBDT,
    formatDate,
    formatDateTime,
    formatNumber,
    formatTime,
} from '@/lib/format';
import { paymentLink } from '@/routes/billing/orders';
import { show as conversationShow } from '@/routes/inbox';
import {
    edit,
    index,
    invoice,
    show,
    status as statusRoute,
} from '@/routes/commerce/orders';

type Props = {
    order: { data: Order } | Order;
    customer: CustomerSummary | null;
    settings: { data: CommerceSettings } | CommerceSettings;
};

function unwrap<T>(v: { data: T } | T): T {
    return v && typeof v === 'object' && 'data' in (v as object)
        ? (v as { data: T }).data
        : (v as T);
}

const FLOW: OrderStatus[] = [
    'draft',
    'confirmed',
    'packed',
    'shipped',
    'delivered',
];
const STAMP: Partial<Record<OrderStatus, keyof Order>> = {
    draft: 'created_at',
    confirmed: 'confirmed_at',
    packed: 'packed_at',
    shipped: 'shipped_at',
    delivered: 'delivered_at',
};

/** Order detail (Figma 33:45084). Courier booking + BDCourier risk come from the COURIERS module via `CourierPanelSlot`. */
export default function OrderShow(props: Props) {
    const t = useT();
    const order = unwrap(props.order);
    const customer = props.customer;
    const [busy, setBusy] = React.useState<OrderStatus | null>(null);
    const [cancelOpen, setCancelOpen] = React.useState(false);
    const [reason, setReason] = React.useState('');

    useOrderRealtime(['order', 'customer']);

    const change = (to: OrderStatus, note?: string, method?: string) => {
        setBusy(to);
        router.post(
            statusRoute(order.id).url,
            { status: to, note, confirmation_method: method },
            {
                preserveScroll: true,
                onFinish: () => setBusy(null),
                onSuccess: () => setCancelOpen(false),
            },
        );
    };

    const flowIndex = FLOW.indexOf(order.status);
    const steps: StepItem[] = FLOW.map((s, i) => {
        const stamp = STAMP[s] ? (order[STAMP[s]!] as string | null) : null;
        const status =
            flowIndex === -1
                ? stamp
                    ? 'complete'
                    : 'upcoming'
                : i < flowIndex || (i === flowIndex && s === 'delivered')
                  ? 'complete'
                  : i === flowIndex
                    ? 'current'
                    : 'upcoming';

        return {
            title: t(`commerce.status.${s}`),
            hint: stamp
                ? formatDateTime(stamp)
                : status === 'current'
                  ? t('commerce.common.now')
                  : undefined,
            status: status as StepItem['status'],
        };
    });
    const primary = order.next_statuses.find(
        (s) => s !== 'cancelled' && s !== 'returned',
    );
    const secondary = order.next_statuses.filter((s) => s !== primary);
    const PrimaryIcon =
        primary === 'confirmed'
            ? Check
            : primary === 'packed'
              ? Package
              : primary === 'shipped'
                ? Truck
                : CheckCircle2;

    return (
        <>
            <Head
                title={`${t('commerce.orders.order')} ${order.display_number}`}
            />
            <div className="flex flex-col gap-6">
                <div className="flex flex-wrap items-start gap-4">
                    <Link
                        href={index().url}
                        className="flex size-10 shrink-0 items-center justify-center rounded-md border border-default bg-surface text-secondary hover:bg-hover"
                        aria-label={t('commerce.common.back')}
                    >
                        <ArrowLeft className="size-5 rtl:rotate-180" />
                    </Link>
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-h2 text-primary">
                                {t('commerce.orders.order')}
                            </h1>
                            <span className="text-title text-secondary tabular">
                                {order.display_number}
                            </span>
                            <OrderStatusBadge status={order.status} />
                            {order.payment_status !== 'unpaid' ? (
                                <Badge
                                    tone={
                                        order.payment_status === 'paid'
                                            ? 'success'
                                            : 'neutral'
                                    }
                                >
                                    {t(
                                        `commerce.payment_status.${order.payment_status}`,
                                    )}
                                </Badge>
                            ) : null}
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-body-sm text-secondary">
                            <SourceIcon order={order} size={14} />
                            {t(
                                `commerce.orders.created_by.${order.created_by_type === 'ai' ? 'ai' : 'user'}`,
                                {
                                    channel: t(
                                        `commerce.source.${order.channel ?? order.source}`,
                                    ),
                                    name: order.created_by?.name ?? '',
                                },
                            )}
                            <span aria-hidden>·</span>
                            {formatDateTime(order.created_at)}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {order.conversation_id ? (
                            <Button variant="secondary" asChild>
                                <Link
                                    href={
                                        conversationShow(order.conversation_id)
                                            .url
                                    }
                                >
                                    <MessageCircle />
                                    {t('commerce.orders.open_chat')}
                                </Link>
                            </Button>
                        ) : null}
                        <Button variant="secondary" asChild>
                            <a
                                href={invoice(order.id).url}
                                target="_blank"
                                rel="noreferrer"
                            >
                                <FileText />
                                {t('commerce.orders.invoice')}
                            </a>
                        </Button>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="secondary"
                                    size="icon"
                                    aria-label={t('commerce.common.more')}
                                >
                                    <MoreHorizontal />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {order.is_editable ? (
                                    <DropdownMenuItem asChild>
                                        <Link href={edit(order.id).url}>
                                            {t('commerce.orders.action.edit')}
                                        </Link>
                                    </DropdownMenuItem>
                                ) : null}
                                <DropdownMenuItem
                                    onSelect={() => {
                                        void navigator.clipboard?.writeText(
                                            window.location.origin +
                                                show(order.id).url,
                                        );
                                        toast.success(t('core.common.copied'));
                                    }}
                                >
                                    {t('commerce.orders.copy_link')}
                                </DropdownMenuItem>
                                {secondary.map((s) => (
                                    <DropdownMenuItem
                                        key={s}
                                        destructive={s === 'cancelled'}
                                        onSelect={() =>
                                            s === 'cancelled'
                                                ? setCancelOpen(true)
                                                : change(s)
                                        }
                                    >
                                        {s === 'cancelled'
                                            ? t('commerce.orders.action.cancel')
                                            : t(`commerce.orders.mark.${s}`)}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                        {primary ? (
                            <Button
                                leadingIcon={<PrimaryIcon />}
                                loading={busy === primary}
                                onClick={() =>
                                    change(
                                        primary,
                                        undefined,
                                        primary === 'confirmed'
                                            ? 'manual'
                                            : undefined,
                                    )
                                }
                            >
                                {t(`commerce.orders.mark.${primary}`)}
                            </Button>
                        ) : null}
                    </div>
                </div>

                <Card elevation="xs" className="gap-3">
                    {order.status === 'cancelled' ||
                    order.status === 'returned' ? (
                        <div className="flex items-center gap-3">
                            <span className="flex size-9 items-center justify-center rounded-full bg-danger-subtle text-danger-text">
                                <XCircle className="size-5" />
                            </span>
                            <div>
                                <div className="text-label text-primary">
                                    {t(`commerce.orders.state.${order.status}`)}
                                </div>
                                <div className="text-body-sm text-secondary">
                                    {formatDateTime(
                                        (order.status === 'cancelled'
                                            ? order.cancelled_at
                                            : order.returned_at) ??
                                            order.created_at,
                                    )}
                                    {order.cancel_reason
                                        ? ` · ${order.cancel_reason}`
                                        : ''}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="overflow-x-auto pb-1">
                            <Stepper
                                steps={steps}
                                formatNumber={(n) => formatNumber(n)}
                                className="min-w-[640px]"
                                label={t('commerce.orders.progress')}
                            />
                        </div>
                    )}
                    {secondary.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-2 text-body-sm text-secondary">
                            {t('commerce.orders.other_outcomes')}
                            {secondary.map((s) => (
                                <button
                                    key={s}
                                    type="button"
                                    onClick={() =>
                                        s === 'cancelled'
                                            ? setCancelOpen(true)
                                            : change(s)
                                    }
                                    className={
                                        s === 'cancelled'
                                            ? 'inline-flex h-6 items-center rounded-sm bg-danger-subtle px-2 text-label-sm text-danger-text'
                                            : 'inline-flex h-6 items-center rounded-sm bg-subtle px-2 text-label-sm text-secondary'
                                    }
                                >
                                    {t(`commerce.status.${s}`)}
                                </button>
                            ))}
                        </div>
                    ) : null}
                </Card>

                <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_368px]">
                    <div className="flex min-w-0 flex-col gap-6">
                        <Card elevation="xs" className="gap-0 p-0">
                            <CardHeader className="border-b border-subtle px-5 py-4">
                                <CardTitle>
                                    {t('commerce.orders.products_count', {
                                        count: formatNumber(
                                            order.items?.length ?? 0,
                                        ),
                                    })}
                                </CardTitle>
                                {order.is_editable ? (
                                    <CardAction>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            asChild
                                        >
                                            <Link href={edit(order.id).url}>
                                                <Pencil />
                                                {t(
                                                    'commerce.orders.action.edit',
                                                )}
                                            </Link>
                                        </Button>
                                    </CardAction>
                                ) : null}
                            </CardHeader>
                            <ul className="divide-y divide-subtle">
                                {(order.items ?? []).map((it) => (
                                    <li
                                        key={it.id}
                                        className="flex items-center gap-3 px-5 py-4"
                                    >
                                        <ProductThumb
                                            url={it.image_url}
                                            seed={it.product_name}
                                            size="lg"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-label text-primary">
                                                {it.product_name}
                                            </div>
                                            {it.variant_title ? (
                                                <div className="text-caption text-secondary">
                                                    {it.variant_title}
                                                </div>
                                            ) : null}
                                            {it.sku ? (
                                                <div className="text-caption text-tertiary tabular">
                                                    {it.sku}
                                                </div>
                                            ) : null}
                                        </div>
                                        <span className="text-body-sm text-secondary tabular">
                                            {formatNumber(it.quantity)} ×{' '}
                                            {formatBDT(it.unit_price_minor)}
                                        </span>
                                        <span className="w-24 text-end text-label text-primary tabular">
                                            {formatBDT(it.line_total_minor)}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                            <dl className="flex flex-col gap-2 border-t border-subtle px-5 py-4 text-body-sm">
                                <Row
                                    label={t('commerce.orders.subtotal')}
                                    value={formatBDT(order.subtotal_minor)}
                                />
                                <Row
                                    label={`${t('commerce.orders.delivery_charge')}${order.delivery_zone ? ` · ${order.delivery_zone.name}` : ''}${order.customer.district_label ? ` (${order.customer.district_label})` : ''}`}
                                    value={
                                        order.delivery_charge_minor === 0
                                            ? t('commerce.orders.free')
                                            : formatBDT(
                                                  order.delivery_charge_minor,
                                              )
                                    }
                                />
                                <Row
                                    label={t('commerce.orders.discount')}
                                    value={`−${formatBDT(order.discount_minor)}`}
                                />
                                <div className="mt-1 flex items-center justify-between border-t border-subtle pt-3 text-title text-primary">
                                    <dt>{t('commerce.orders.total')}</dt>
                                    <dd className="tabular">
                                        {formatBDT(order.total_minor)}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between text-title text-brand-text">
                                    <dt>{t('commerce.orders.cod_collect')}</dt>
                                    <dd className="tabular">
                                        {formatBDT(order.cod_amount_minor)}
                                    </dd>
                                </div>
                            </dl>
                        </Card>

                        <Card elevation="xs">
                            <CardHeader>
                                <div className="flex min-w-0 flex-1 flex-col gap-1">
                                    <CardTitle>
                                        {t(
                                            'commerce.orders.confirmation_title',
                                        )}
                                    </CardTitle>
                                    <p className="text-body-sm text-secondary">
                                        {t('commerce.orders.confirmation_hint')}
                                    </p>
                                </div>
                                <CardAction>
                                    <ConfirmationPill order={order} />
                                </CardAction>
                            </CardHeader>
                            {order.status === 'draft' ? (
                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        size="sm"
                                        leadingIcon={<Check />}
                                        loading={busy === 'confirmed'}
                                        onClick={() =>
                                            change(
                                                'confirmed',
                                                undefined,
                                                'call',
                                            )
                                        }
                                    >
                                        {t('commerce.orders.confirmed_by_call')}
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        leadingIcon={<XCircle />}
                                        onClick={() => setCancelOpen(true)}
                                    >
                                        {t('commerce.orders.action.cancel')}
                                    </Button>
                                </div>
                            ) : (
                                <p className="text-body-sm text-secondary">
                                    {order.confirmed_at
                                        ? t('commerce.orders.confirmed_at', {
                                              when: formatDateTime(
                                                  order.confirmed_at,
                                              ),
                                              method: t(
                                                  `commerce.confirmation.${order.confirmation_method ?? 'manual'}`,
                                              ),
                                          })
                                        : t('commerce.orders.not_confirmed')}
                                </p>
                            )}
                        </Card>

                        <Card elevation="xs">
                            <CardTitle>
                                {t('commerce.orders.timeline')}
                            </CardTitle>
                            <ol className="flex flex-col gap-4">
                                {(order.events ?? []).map((e) => (
                                    <li key={e.id} className="flex gap-3">
                                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-subtle text-secondary [&_svg]:size-4">
                                            {e.actor_type === 'ai' ? (
                                                <Bot />
                                            ) : e.to_status === 'cancelled' ? (
                                                <XCircle />
                                            ) : (
                                                <CheckCircle2 />
                                            )}
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-label text-primary">
                                                {e.from_status
                                                    ? t(
                                                          'commerce.orders.event.changed',
                                                          {
                                                              from: t(
                                                                  `commerce.status.${e.from_status}`,
                                                              ),
                                                              to: t(
                                                                  `commerce.status.${e.to_status}`,
                                                              ),
                                                          },
                                                      )
                                                    : t(
                                                          `commerce.orders.event.created_${e.actor_type === 'ai' ? 'ai' : 'user'}`,
                                                      )}
                                            </div>
                                            <div className="text-caption text-secondary">
                                                {e.actor?.name ??
                                                    t(
                                                        `commerce.orders.actor.${e.actor_type}`,
                                                    )}
                                                {noteText(e.note, t)}
                                            </div>
                                        </div>
                                        <time
                                            className="text-caption text-tertiary tabular"
                                            dateTime={e.created_at}
                                        >
                                            {formatDate(
                                                e.created_at,
                                                undefined,
                                                { withYear: false },
                                            )}{' '}
                                            {formatTime(e.created_at)}
                                        </time>
                                    </li>
                                ))}
                                {order.internal_note ? (
                                    <li className="flex gap-3">
                                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-subtle text-secondary">
                                            <StickyNote className="size-4" />
                                        </span>
                                        <div>
                                            <div className="text-label text-primary">
                                                {t(
                                                    'commerce.orders.internal_note',
                                                )}
                                            </div>
                                            <div className="text-caption text-secondary">
                                                “{order.internal_note}”
                                            </div>
                                        </div>
                                    </li>
                                ) : null}
                            </ol>
                        </Card>
                    </div>

                    <div className="flex min-w-0 flex-col gap-6">
                        <Card elevation="xs">
                            <CardHeader>
                                <CardTitle className="flex-1">
                                    {t('commerce.orders.customer')}
                                </CardTitle>
                                <User className="size-4 text-tertiary" />
                            </CardHeader>
                            <div className="flex items-center gap-3">
                                <Avatar
                                    name={order.customer.name}
                                    src={customer?.avatar_url ?? undefined}
                                    size="lg"
                                />
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-title text-primary">
                                        {order.customer.name}
                                    </div>
                                    <div className="text-body-sm text-secondary tabular">
                                        {order.customer.phone_local}
                                    </div>
                                </div>
                                <Button
                                    variant="secondary"
                                    size="icon"
                                    aria-label={t('commerce.orders.copy_phone')}
                                    onClick={() => {
                                        void navigator.clipboard?.writeText(
                                            order.customer.phone_local,
                                        );
                                        toast.success(t('core.common.copied'));
                                    }}
                                >
                                    <Copy />
                                </Button>
                            </div>
                            {customer ? (
                                <>
                                    <div className="grid grid-cols-3 gap-2">
                                        <Stat
                                            value={customer.orders_count}
                                            label={t(
                                                'commerce.orders.total_orders',
                                            )}
                                        />
                                        <Stat
                                            value={customer.delivered_count}
                                            label={t(
                                                'commerce.status.delivered',
                                            )}
                                        />
                                        <Stat
                                            value={customer.returned_count}
                                            label={t(
                                                'commerce.status.returned',
                                            )}
                                        />
                                    </div>
                                    {/* Slot: BDCourier risk row (COURIERS module); nothing renders until it exists. */}
                                    <CourierHistorySlot
                                        contact={customer}
                                        variant="compact"
                                    />
                                </>
                            ) : null}
                        </Card>

                        <Card elevation="xs">
                            <CardHeader>
                                <CardTitle className="flex-1">
                                    {t('commerce.orders.address')}
                                </CardTitle>
                            </CardHeader>
                            <p className="text-body text-primary">
                                {order.customer.address}
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {order.delivery_zone ? (
                                    <Badge tone="brand">
                                        {order.delivery_zone.name}
                                    </Badge>
                                ) : null}
                                {order.customer.area_label ? (
                                    <Badge>{order.customer.area_label}</Badge>
                                ) : null}
                                {order.customer.district_label ? (
                                    <Badge>
                                        {order.customer.district_label}
                                    </Badge>
                                ) : null}
                                <Badge>
                                    {t('commerce.orders.charge', {
                                        amount: formatBDT(
                                            order.delivery_charge_minor,
                                        ),
                                    })}
                                </Badge>
                                {order.delivery_zone?.min_days ? (
                                    <Badge>
                                        {t('commerce.zones.days', {
                                            min: formatNumber(
                                                order.delivery_zone.min_days,
                                            ),
                                            max: formatNumber(
                                                order.delivery_zone.max_days ??
                                                    order.delivery_zone
                                                        .min_days,
                                            ),
                                        })}
                                    </Badge>
                                ) : null}
                            </div>
                            {order.note ? (
                                <p className="rounded-md bg-subtle px-3 py-2 text-body-sm text-secondary">
                                    {order.note}
                                </p>
                            ) : null}
                        </Card>

                        {/* Slot: courier booking + risk (COURIERS module). Static placeholder until it exists. */}
                        <CourierPanelSlot order={order} />

                        <PaymentCard order={order} />
                    </div>
                </div>
            </div>

            <CancelDialog
                open={cancelOpen}
                count={1}
                reason={reason}
                setReason={setReason}
                busy={busy === 'cancelled'}
                onClose={() => setCancelOpen(false)}
                onConfirm={() => change('cancelled', reason)}
            />
        </>
    );
}

function noteText(note: string | null, t: ReturnType<typeof useT>): string {
    if (!note || note === 'ai_draft') {
        return '';
    }

    if (note.startsWith('advance_paid:')) {
        return ` · ${t('commerce.orders.advance_paid_note', { amount: formatBDT(Number(note.split(':')[2] ?? 0)) })}`;
    }

    if (note.startsWith('confirmed_via_')) {
        return ` · ${t(`commerce.confirmation.${note.slice('confirmed_via_'.length)}`)}`;
    }

    return ` · ${note}`;
}

function Row({
    label,
    value,
}: {
    label: React.ReactNode;
    value: React.ReactNode;
}) {
    return (
        <div className="flex items-center justify-between gap-4 text-secondary">
            <dt className="min-w-0 truncate">{label}</dt>
            <dd className="shrink-0 text-primary tabular">{value}</dd>
        </div>
    );
}

function Stat({ value, label }: { value: number; label: string }) {
    return (
        <div className="rounded-md bg-subtle px-3 py-2">
            <div className="text-title text-primary tabular">
                {formatNumber(value)}
            </div>
            <div className="text-caption text-secondary">{label}</div>
        </div>
    );
}

OrderShow.layout = (props: Props) => ({
    breadcrumbs: [
        { label: translate('commerce.nav.orders_products') },
        { label: translate('commerce.nav.orders'), href: index().url },
        { label: unwrap(props.order).display_number },
    ],
    content: 'wide',
});

/** Payment summary + BILLING's advance-payment link (bKash/Nagad): create, show and copy. */
function PaymentCard({ order }: { order: Order }) {
    const t = useT();
    const [url, setUrl] = React.useState<string | null>(null);
    const [busy, setBusy] = React.useState(false);
    const canLink =
        order.payment_status === 'unpaid' &&
        !['cancelled', 'returned', 'delivered'].includes(order.status);

    const copy = (value: string) => {
        void navigator.clipboard?.writeText(value);
        toast.success(t('core.common.copied'));
    };

    const create = async () => {
        setBusy(true);
        try {
            const res = await http<{ url: string }>(paymentLink(order.id).url, {
                method: 'POST',
                body: {},
            });
            setUrl(res.url);
            copy(res.url);
        } catch (e) {
            toast.error(
                e instanceof HttpError && e.body?.message
                    ? e.body.message
                    : t('commerce.orders.payment_link_failed'),
            );
        } finally {
            setBusy(false);
        }
    };

    return (
        <Card elevation="xs">
            <CardHeader>
                <CardTitle className="flex-1">
                    {t('commerce.orders.payment')}
                </CardTitle>
                <Badge
                    tone={
                        order.payment_status === 'paid'
                            ? 'success'
                            : order.payment_status === 'refunded'
                              ? 'neutral'
                              : 'warning'
                    }
                >
                    {t(`commerce.payment_status.${order.payment_status}`)}
                </Badge>
            </CardHeader>
            <dl className="flex flex-col gap-2 text-body-sm">
                <Row
                    label={t('commerce.orders.method')}
                    value={t(
                        `commerce.orders.payment_method.${order.payment_method}`,
                    )}
                />
                {order.advance_paid_minor > 0 ? (
                    <Row
                        label={t('commerce.orders.advance_paid')}
                        value={formatBDT(order.advance_paid_minor)}
                    />
                ) : null}
                <Row
                    label={t('commerce.orders.cod_collect')}
                    value={formatBDT(order.cod_amount_minor)}
                />
            </dl>
            {canLink ? (
                <div className="mt-4 flex flex-col gap-2 border-t border-subtle pt-4">
                    {url ? (
                        <div className="flex items-center gap-2">
                            <Input
                                readOnly
                                value={url}
                                aria-label={t('commerce.orders.payment_link')}
                                onFocus={(e) => e.currentTarget.select()}
                            />
                            <Button
                                variant="secondary"
                                size="icon"
                                aria-label={t('core.common.copy')}
                                onClick={() => copy(url)}
                            >
                                <Copy />
                            </Button>
                        </div>
                    ) : null}
                    <Button
                        variant="secondary"
                        leadingIcon={<Link2 />}
                        loading={busy}
                        onClick={create}
                    >
                        {url
                            ? t('commerce.orders.payment_link_new')
                            : t('commerce.orders.payment_link')}
                    </Button>
                    <p className="text-caption text-tertiary">
                        {t('commerce.orders.payment_link_hint')}
                    </p>
                </div>
            ) : null}
        </Card>
    );
}
