import { Head, Link, router } from '@inertiajs/react';
import {
    Check,
    ClipboardCheck,
    Clock,
    Download,
    Filter,
    MapPin,
    MoreHorizontal,
    Package,
    Plus,
    Printer,
    ShoppingBag,
    Truck,
    TrendingDown,
    X,
} from 'lucide-react';
import * as React from 'react';
import type { DateRange } from 'react-day-picker';
import { ListPagination } from '@/components/commerce/list-pagination';
import { CancelDialog } from '@/components/commerce/cancel-dialog';
import {
    ConfirmationPill,
    OrderStatusBadge,
    SourceIcon,
} from '@/components/commerce/order-bits';
import type {
    Order,
    OrderStatus,
    Paginated,
    Zone,
} from '@/components/commerce/types';
import { useOrderRealtime } from '@/components/commerce/use-order-realtime';
import { Button } from '@/components/ui/button';
import { DateRangePicker } from '@/components/ui/date-picker';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiCard } from '@/components/ui/kpi-card';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput } from '@/components/ui/search-input';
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
    TableSelectCell,
    useRowSelection,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { t as translate, useT } from '@/i18n';
import {
    formatBDT,
    formatDate,
    formatNumber,
    formatPercent,
    formatTime,
} from '@/lib/format';
import { index as zonesIndex } from '@/routes/commerce/delivery-zones';
import {
    bulkStatus,
    create,
    edit,
    index,
    invoice,
    show,
    status as statusRoute,
} from '@/routes/commerce/orders';

type Filters = {
    q?: string;
    status?: string;
    channel?: string;
    delivery_zone_id?: string;
    from?: string;
    to?: string;
};
type Stats = {
    today: number;
    today_delta_pct: number | null;
    pending_confirmation: number;
    pending_over_2h: number;
    cod_due_minor: number;
    in_transit: number;
    ready_to_ship: number;
    return_rate_pct: number;
};

type Props = {
    orders: Paginated<Order>;
    filters: Filters;
    counts: Record<string, number>;
    stats: Stats;
    zones: { data: Zone[] } | Zone[];
};

const TABS: ('all' | OrderStatus)[] = [
    'all',
    'draft',
    'confirmed',
    'packed',
    'shipped',
    'delivered',
    'returned',
    'cancelled',
];
const CHANNELS = [
    'messenger',
    'instagram',
    'whatsapp',
    'comment',
    'tiktok',
    'manual',
];

function list<T>(v: { data: T[] } | T[]): T[] {
    return Array.isArray(v) ? v : v.data;
}

function toYmd(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function relativeDay(iso: string, t: (k: string) => string): string {
    const d = new Date(iso);
    const today = new Date();
    const y = new Date();
    y.setDate(today.getDate() - 1);

    if (d.toDateString() === today.toDateString()) {
        return `${t('commerce.common.today')}, ${formatTime(d)}`;
    }

    if (d.toDateString() === y.toDateString()) {
        return `${t('commerce.common.yesterday')}, ${formatTime(d)}`;
    }

    return `${formatDate(d, undefined, { withYear: false })}, ${formatTime(d)}`;
}

/** Orders list (Figma 33:10418 · dark 33:21851 · EN 77:8375 · empty 33:21930 · mobile 33:27766). */
export default function OrdersIndex({
    orders,
    filters,
    counts,
    stats,
    zones,
}: Props) {
    const t = useT();
    const rows = orders.data;
    const sel = useRowSelection(rows.map((o) => o.id));
    const [q, setQ] = React.useState(filters.q ?? '');
    const [cancelFor, setCancelFor] = React.useState<string[] | null>(null);
    const [reason, setReason] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const zoneList = list(zones);
    const active = (filters.status ?? 'all') as 'all' | OrderStatus;
    const hasFilters = Boolean(
        filters.q ||
        filters.channel ||
        filters.delivery_zone_id ||
        filters.from ||
        filters.status,
    );

    useOrderRealtime(['orders', 'counts', 'stats']);

    const apply = React.useCallback(
        (patch: Partial<Filters>) => {
            const next = { ...filters, ...patch };
            const clean = Object.fromEntries(
                Object.entries(next).filter(
                    ([, v]) => v !== undefined && v !== '' && v !== 'all',
                ),
            );
            router.get(index().url, clean, {
                preserveState: true,
                preserveScroll: true,
                replace: true,
            });
        },
        [filters],
    );

    React.useEffect(() => {
        if ((filters.q ?? '') === q) {
            return;
        }

        const id = setTimeout(() => apply({ q }), 350);

        return () => clearTimeout(id);
    }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

    const changeStatus = (ids: string[], to: OrderStatus, note?: string) => {
        setBusy(true);
        const done = {
            preserveScroll: true,
            onFinish: () => setBusy(false),
            onSuccess: () => {
                sel.clear();
                setCancelFor(null);
                setReason('');
            },
        };

        if (ids.length === 1) {
            router.post(statusRoute(ids[0]).url, { status: to, note }, done);
        } else {
            router.post(
                bulkStatus().url,
                { order_ids: ids, status: to, note },
                done,
            );
        }
    };

    const selectedIds = [...sel.selected];
    const range: DateRange | undefined = filters.from
        ? {
              from: new Date(filters.from),
              to: filters.to ? new Date(filters.to) : undefined,
          }
        : undefined;
    const subtitle = t('commerce.orders.subtitle', {
        today: formatNumber(stats.today),
        pending: formatNumber(stats.pending_confirmation),
        ready: formatNumber(stats.ready_to_ship),
    });

    return (
        <>
            <Head title={t('commerce.orders.title')} />
            <div className="flex flex-col gap-6">
                <PageHeader
                    title={t('commerce.orders.title')}
                    description={subtitle}
                    actions={
                        <>
                            <Button
                                variant="secondary"
                                leadingIcon={<Download />}
                                disabled
                                title={t('commerce.common.coming_soon')}
                                className="max-md:hidden"
                            >
                                {t('commerce.orders.export')}
                            </Button>
                            <Button
                                variant="secondary"
                                asChild
                                className="max-md:hidden"
                            >
                                <Link href={zonesIndex().url}>
                                    <MapPin />
                                    {t('commerce.zones.short')}
                                </Link>
                            </Button>
                            <Button asChild>
                                <Link href={create().url}>
                                    <Plus />
                                    {t('commerce.orders.new')}
                                </Link>
                            </Button>
                        </>
                    }
                />

                <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                    <KpiCard
                        label={t('commerce.orders.kpi.today')}
                        value={formatNumber(stats.today)}
                        icon={<ShoppingBag />}
                        delta={
                            stats.today_delta_pct !== null
                                ? `${stats.today_delta_pct > 0 ? '+' : ''}${formatPercent(stats.today_delta_pct)}`
                                : undefined
                        }
                        trend={
                            stats.today_delta_pct === null
                                ? 'neutral'
                                : stats.today_delta_pct >= 0
                                  ? 'up'
                                  : 'down'
                        }
                        comparison={t('commerce.orders.kpi.vs_yesterday')}
                    />
                    <KpiCard
                        label={t('commerce.orders.kpi.pending')}
                        value={formatNumber(stats.pending_confirmation)}
                        icon={<Clock />}
                        delta={formatNumber(stats.pending_over_2h)}
                        comparison={t('commerce.orders.kpi.over_2h')}
                    />
                    <KpiCard
                        label={t('commerce.orders.kpi.cod_due')}
                        value={formatBDT(stats.cod_due_minor)}
                        icon={<Truck />}
                        delta={formatNumber(stats.in_transit)}
                        comparison={t('commerce.orders.kpi.in_transit')}
                    />
                    <KpiCard
                        label={t('commerce.orders.kpi.return_rate')}
                        value={formatPercent(stats.return_rate_pct)}
                        icon={<TrendingDown />}
                        lowerIsBetter
                        comparison={t('commerce.orders.kpi.last_30')}
                    />
                </div>

                <Tabs
                    value={active}
                    onValueChange={(v) =>
                        apply({ status: v === 'all' ? undefined : v })
                    }
                >
                    <div className="overflow-x-auto border-b border-default">
                        <TabsList>
                            {TABS.map((s) => (
                                <TabsTrigger
                                    key={s}
                                    value={s}
                                    count={formatNumber(counts[s] ?? 0)}
                                >
                                    {s === 'all'
                                        ? t('commerce.common.all')
                                        : t(`commerce.status.${s}`)}
                                </TabsTrigger>
                            ))}
                        </TabsList>
                    </div>
                </Tabs>

                <div className="flex flex-wrap items-center gap-3">
                    <SearchInput
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        onClear={() => setQ('')}
                        placeholder={t('commerce.orders.search')}
                        size="sm"
                        containerClassName="w-full md:w-64"
                        aria-label={t('commerce.orders.search')}
                    />
                    <Select
                        value={filters.channel ?? 'all'}
                        onValueChange={(v) => apply({ channel: v })}
                    >
                        <SelectTrigger
                            size="sm"
                            className="w-44"
                            aria-label={t('commerce.orders.filter.channel')}
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">
                                {t('commerce.orders.filter.channel_all')}
                            </SelectItem>
                            {CHANNELS.map((c) => (
                                <SelectItem key={c} value={c}>
                                    {t(`commerce.source.${c}`)}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Select
                        value={filters.delivery_zone_id ?? 'all'}
                        onValueChange={(v) => apply({ delivery_zone_id: v })}
                    >
                        <SelectTrigger
                            size="sm"
                            className="w-48"
                            aria-label={t('commerce.orders.filter.zone')}
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">
                                {t('commerce.orders.filter.zone_all')}
                            </SelectItem>
                            {zoneList.map((z) => (
                                <SelectItem key={z.id} value={z.id}>
                                    {z.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    {hasFilters ? (
                        <Button
                            variant="ghost"
                            size="sm"
                            leadingIcon={<Filter />}
                            onClick={() => {
                                setQ('');
                                router.get(index().url);
                            }}
                        >
                            {t('commerce.common.clear_filters')}
                        </Button>
                    ) : null}
                    <DateRangePicker
                        className="md:ms-auto"
                        value={range}
                        placeholder={t('commerce.orders.filter.any_date')}
                        onChange={(r) =>
                            apply({
                                from: r?.from ? toYmd(r.from) : undefined,
                                to: r?.to
                                    ? toYmd(r.to)
                                    : r?.from
                                      ? toYmd(r.from)
                                      : undefined,
                            })
                        }
                    />
                </div>

                {sel.count > 0 ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-brand-subtle px-4 py-2">
                        <span className="me-auto text-label text-brand-text">
                            {t('commerce.orders.selected', {
                                count: formatNumber(sel.count),
                            })}
                        </span>
                        <Button
                            size="sm"
                            variant="secondary"
                            leadingIcon={<Check />}
                            disabled={busy}
                            onClick={() =>
                                changeStatus(selectedIds, 'confirmed')
                            }
                        >
                            {t('commerce.orders.action.confirm')}
                        </Button>
                        <Button
                            size="sm"
                            variant="secondary"
                            leadingIcon={<Package />}
                            disabled={busy}
                            onClick={() => changeStatus(selectedIds, 'packed')}
                        >
                            {t('commerce.orders.action.packed')}
                        </Button>
                        <Button
                            size="sm"
                            variant="secondary"
                            leadingIcon={<Printer />}
                            onClick={() =>
                                selectedIds.forEach((id) =>
                                    window.open(invoice(id).url, '_blank'),
                                )
                            }
                        >
                            {t('commerce.orders.action.print')}
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            leadingIcon={<X />}
                            onClick={() => setCancelFor(selectedIds)}
                        >
                            {t('commerce.orders.action.cancel')}
                        </Button>
                    </div>
                ) : null}

                {rows.length === 0 ? (
                    <div className="rounded-lg border border-default bg-surface py-16">
                        <EmptyState
                            icon={<ClipboardCheck />}
                            tone="brand"
                            title={
                                hasFilters
                                    ? t('commerce.orders.empty_filtered')
                                    : t('commerce.orders.empty_title')
                            }
                            description={
                                hasFilters
                                    ? t('commerce.orders.empty_filtered_hint')
                                    : t('commerce.orders.empty_hint')
                            }
                            actions={
                                hasFilters ? (
                                    <Button
                                        variant="secondary"
                                        onClick={() => {
                                            setQ('');
                                            router.get(index().url);
                                        }}
                                    >
                                        {t('commerce.common.clear_filters')}
                                    </Button>
                                ) : (
                                    <Button asChild>
                                        <Link href={create().url}>
                                            <Plus />
                                            {t('commerce.orders.new')}
                                        </Link>
                                    </Button>
                                )
                            }
                        />
                    </div>
                ) : (
                    <>
                        {/* Mobile cards (Figma 33:27766) */}
                        <ul className="flex flex-col gap-3 md:hidden">
                            {rows.map((o) => (
                                <li key={o.id}>
                                    <Link
                                        href={show(o.id).url}
                                        className="flex flex-col gap-2 rounded-lg border border-default bg-surface p-4 shadow-xs"
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className="text-label text-primary tabular">
                                                {o.display_number}
                                            </span>
                                            <span className="text-caption text-tertiary">
                                                {relativeDay(o.created_at, t)}
                                            </span>
                                            <OrderStatusBadge
                                                status={o.status}
                                                className="ms-auto"
                                            />
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <SourceIcon order={o} />
                                            <span className="truncate text-body text-primary">
                                                {o.customer.name}
                                            </span>
                                            <span className="ms-auto text-label text-primary tabular">
                                                {formatBDT(o.total_minor)}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 text-caption text-secondary">
                                            <span className="truncate">
                                                {o.first_item_name}
                                            </span>
                                            <span className="ms-auto shrink-0">
                                                {o.delivery_zone?.name ??
                                                    o.customer.district_label}
                                            </span>
                                        </div>
                                    </Link>
                                </li>
                            ))}
                        </ul>

                        <TableContainer className="max-md:hidden">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableSelectCell
                                            as="th"
                                            checked={sel.headerState}
                                            onCheckedChange={sel.toggleAll}
                                            label={t(
                                                'commerce.common.select_all',
                                            )}
                                        />
                                        <TableHead>
                                            {t('commerce.orders.col.order')}
                                        </TableHead>
                                        <TableHead>
                                            {t('commerce.orders.col.customer')}
                                        </TableHead>
                                        <TableHead>
                                            {t('commerce.orders.col.product')}
                                        </TableHead>
                                        <TableHead>
                                            {t('commerce.orders.col.total')}
                                        </TableHead>
                                        <TableHead>
                                            {t('commerce.orders.col.zone')}
                                        </TableHead>
                                        <TableHead>
                                            {t(
                                                'commerce.orders.col.confirmation',
                                            )}
                                        </TableHead>
                                        <TableHead>
                                            {t('commerce.orders.col.status')}
                                        </TableHead>
                                        <TableHead className="w-12">
                                            <span className="sr-only">
                                                {t('commerce.common.actions')}
                                            </span>
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {rows.map((o) => (
                                        <TableRow
                                            key={o.id}
                                            selected={sel.isSelected(o.id)}
                                            className="cursor-pointer"
                                            onClick={(e) => {
                                                if (
                                                    (
                                                        e.target as HTMLElement
                                                    ).closest(
                                                        'button,a,[role=checkbox],[role=menuitem]',
                                                    )
                                                ) {
                                                    return;
                                                }

                                                router.visit(show(o.id).url);
                                            }}
                                        >
                                            <TableSelectCell
                                                checked={sel.isSelected(o.id)}
                                                onCheckedChange={(v) =>
                                                    sel.toggle(o.id, v)
                                                }
                                                label={o.display_number}
                                            />
                                            <TableCell>
                                                <Link
                                                    href={show(o.id).url}
                                                    className="text-label text-primary tabular hover:underline"
                                                >
                                                    {o.display_number}
                                                </Link>
                                                <div className="text-caption text-tertiary">
                                                    {relativeDay(
                                                        o.created_at,
                                                        t,
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <SourceIcon order={o} />
                                                    <div className="min-w-0">
                                                        <div className="max-w-40 truncate text-body-sm text-primary">
                                                            {o.customer.name}
                                                        </div>
                                                        <div className="text-caption text-secondary tabular">
                                                            {
                                                                o.customer
                                                                    .phone_local
                                                            }
                                                        </div>
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="max-w-44 truncate text-body-sm text-primary">
                                                    {o.first_item_name}
                                                </div>
                                                <div className="text-caption text-tertiary">
                                                    {t(
                                                        'commerce.orders.items_count',
                                                        {
                                                            count: formatNumber(
                                                                o.items_quantity ??
                                                                    o.items_count ??
                                                                    0,
                                                            ),
                                                        },
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="text-label text-primary tabular">
                                                    {formatBDT(o.total_minor)}
                                                </div>
                                                <div className="text-caption text-tertiary">
                                                    {o.payment_status === 'paid'
                                                        ? t(
                                                              'commerce.payment_status.paid',
                                                          )
                                                        : t(
                                                              'commerce.orders.cod',
                                                          )}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="max-w-36 truncate text-body-sm text-primary">
                                                    {o.delivery_zone?.name ??
                                                        o.customer
                                                            .district_label ??
                                                        '—'}
                                                </div>
                                                <div className="text-caption text-tertiary">
                                                    {t(
                                                        'commerce.orders.charge',
                                                        {
                                                            amount: formatBDT(
                                                                o.delivery_charge_minor,
                                                            ),
                                                        },
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <ConfirmationPill order={o} />
                                            </TableCell>
                                            <TableCell>
                                                <OrderStatusBadge
                                                    status={o.status}
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger
                                                        asChild
                                                    >
                                                        <button
                                                            type="button"
                                                            className="flex size-8 items-center justify-center rounded-md text-secondary hover:bg-hover"
                                                            aria-label={t(
                                                                'commerce.common.actions',
                                                            )}
                                                        >
                                                            <MoreHorizontal className="size-4" />
                                                        </button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem
                                                            asChild
                                                        >
                                                            <Link
                                                                href={
                                                                    show(o.id)
                                                                        .url
                                                                }
                                                            >
                                                                {t(
                                                                    'commerce.orders.action.view',
                                                                )}
                                                            </Link>
                                                        </DropdownMenuItem>
                                                        {o.is_editable ? (
                                                            <DropdownMenuItem
                                                                asChild
                                                            >
                                                                <Link
                                                                    href={
                                                                        edit(
                                                                            o.id,
                                                                        ).url
                                                                    }
                                                                >
                                                                    {t(
                                                                        'commerce.orders.action.edit',
                                                                    )}
                                                                </Link>
                                                            </DropdownMenuItem>
                                                        ) : null}
                                                        <DropdownMenuItem
                                                            onSelect={() =>
                                                                window.open(
                                                                    invoice(
                                                                        o.id,
                                                                    ).url,
                                                                    '_blank',
                                                                )
                                                            }
                                                        >
                                                            {t(
                                                                'commerce.orders.action.print',
                                                            )}
                                                        </DropdownMenuItem>
                                                        {o.next_statuses
                                                            .length > 0 ? (
                                                            <DropdownMenuSeparator />
                                                        ) : null}
                                                        {o.next_statuses.map(
                                                            (s) =>
                                                                s ===
                                                                'cancelled' ? (
                                                                    <DropdownMenuItem
                                                                        key={s}
                                                                        destructive
                                                                        onSelect={() =>
                                                                            setCancelFor(
                                                                                [
                                                                                    o.id,
                                                                                ],
                                                                            )
                                                                        }
                                                                    >
                                                                        {t(
                                                                            'commerce.orders.action.cancel',
                                                                        )}
                                                                    </DropdownMenuItem>
                                                                ) : (
                                                                    <DropdownMenuItem
                                                                        key={s}
                                                                        onSelect={() =>
                                                                            changeStatus(
                                                                                [
                                                                                    o.id,
                                                                                ],
                                                                                s,
                                                                            )
                                                                        }
                                                                    >
                                                                        {t(
                                                                            `commerce.orders.mark.${s}`,
                                                                        )}
                                                                    </DropdownMenuItem>
                                                                ),
                                                        )}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                            <div className="border-t border-default px-4 py-3">
                                <ListPagination page={orders} />
                            </div>
                        </TableContainer>
                        <div className="md:hidden">
                            <ListPagination page={orders} />
                        </div>
                    </>
                )}
            </div>

            <CancelDialog
                open={cancelFor !== null}
                count={cancelFor?.length ?? 0}
                reason={reason}
                setReason={setReason}
                busy={busy}
                onClose={() => setCancelFor(null)}
                onConfirm={() =>
                    cancelFor && changeStatus(cancelFor, 'cancelled', reason)
                }
            />
        </>
    );
}

OrdersIndex.layout = () => ({
    breadcrumbs: [
        { label: translate('commerce.nav.orders_products') },
        { label: translate('commerce.nav.orders') },
    ],
    content: 'wide',
});
