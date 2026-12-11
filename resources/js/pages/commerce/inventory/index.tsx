import { Head, Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowDownLeft,
    ArrowUpRight,
    Boxes,
    Clock,
    Package,
    Plus,
    Sparkles,
    Tag,
    Upload,
} from 'lucide-react';
import * as React from 'react';
import { AdjustStockSheet } from '@/components/commerce/adjust-stock-sheet';
import { ListPagination } from '@/components/commerce/list-pagination';
import { ProductThumb } from '@/components/commerce/product-thumb';
import { QtyStepper } from '@/components/commerce/qty-stepper';
import { StockBadge } from '@/components/commerce/stock-badge';
import type {
    Category,
    CommerceSettings,
    InventoryItem,
    Paginated,
    Product,
    StockMovement,
} from '@/components/commerce/types';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardDescription,
    CardHeader,
    CardTitle,
    CardTitles,
} from '@/components/ui/card';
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
import { Switch } from '@/components/ui/switch';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { t as translate, useT } from '@/i18n';
import { formatBDT, formatNumber, formatRelativeShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
    adjust as adjustRoute,
    index,
    settings as settingsRoute,
} from '@/routes/commerce/inventory';
import { importMethod } from '@/routes/commerce/products';

type Wrapped<T> = { data: T } | T;
type Kpis = {
    variants: number;
    on_hand: number;
    on_hand_delta_7d: number;
    stock_value_minor: number;
    cost_value_minor: number;
    low_stock: number;
    out_of_stock: number;
    reserved: number;
    reserved_orders: number;
};
type Props = {
    items: Paginated<InventoryItem>;
    filters: { tab?: string; q?: string; category_id?: string; sort?: string };
    counts: Record<string, number>;
    kpis: Kpis;
    demand: {
        customers: number;
        variants: {
            variant_id: string | null;
            product_name: string;
            variant_title: string | null;
            waiting: number;
        }[];
    };
    movements: Wrapped<StockMovement[]>;
    settings: Wrapped<CommerceSettings>;
    categories: Wrapped<Category[]>;
    adjust: Wrapped<Product> | null;
    can: { manage: boolean };
};

function unwrap<T>(v: Wrapped<T>): T {
    return v &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        'data' in (v as object)
        ? (v as { data: T }).data
        : (v as T);
}

const RULES = [
    'reserve_on_confirm',
    'release_pending_after_24h',
    'hide_from_ai_when_sold_out',
    'notify_low_stock',
    'allow_oversell',
] as const;
const TABS = ['all', 'low', 'out', 'reserved'] as const;

/** Inventory (Figma 80:11822 light BN · 83:3847 dark · 83:4819 EN · adjust drawer 85:4864). */
export default function Inventory(props: Props) {
    const t = useT();
    const { items, filters, counts, kpis, demand, can } = props;
    const movements = unwrap(props.movements);
    const settings = unwrap(props.settings);
    const categories = unwrap(props.categories);
    const adjustProduct = props.adjust ? unwrap(props.adjust) : null;
    const [q, setQ] = React.useState(filters.q ?? '');
    const [pending, setPending] = React.useState<Record<string, number>>({});

    const apply = (patch: Partial<Props['filters']>) => {
        const next = Object.fromEntries(
            Object.entries({ ...filters, ...patch }).filter(
                ([, v]) => v && v !== 'all',
            ),
        );
        router.get(index().url, next, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            only: ['items', 'filters', 'counts'],
        });
    };

    React.useEffect(() => {
        if ((filters.q ?? '') === q) {
            return;
        }

        const id = setTimeout(() => apply({ q }), 350);

        return () => clearTimeout(id);
    }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

    const openAdjust = (productId: string | null) => {
        const url = new URL(window.location.href);

        if (productId) {
            url.searchParams.set('adjust', productId);
        } else {
            url.searchParams.delete('adjust');
        }

        router.get(
            url.pathname + url.search,
            {},
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                only: ['adjust'],
            },
        );
    };

    // Row stepper: debounce, then save the delta as a "correction" movement.
    const timers = React.useRef<Record<string, ReturnType<typeof setTimeout>>>(
        {},
    );
    const step = (it: InventoryItem, value: number) => {
        const delta = value - it.stock_qty;
        setPending((p) => ({ ...p, [it.id]: value }));
        clearTimeout(timers.current[it.id]);
        timers.current[it.id] = setTimeout(() => {
            if (delta === 0) {
                return;
            }

            router.post(
                adjustRoute().url,
                {
                    reason: 'correction',
                    mode: 'add',
                    items: [{ variant_id: it.id, quantity: delta }],
                },
                {
                    preserveScroll: true,
                    only: [
                        'items',
                        'kpis',
                        'counts',
                        'movements',
                        'demand',
                        'flash',
                    ],
                    onFinish: () =>
                        setPending((p) =>
                            Object.fromEntries(
                                Object.entries(p).filter(([k]) => k !== it.id),
                            ),
                        ),
                },
            );
        }, 700);
    };

    const toggleRule = (key: string, value: boolean) =>
        router.patch(
            settingsRoute().url,
            { stock_rules: { [key]: value } },
            { preserveScroll: true, only: ['settings', 'flash'] },
        );
    const active = (filters.tab ?? 'all') as (typeof TABS)[number];

    return (
        <>
            <Head title={t('commerce.inventory.title')} />
            <div className="flex flex-col gap-6">
                <PageHeader
                    title={t('commerce.inventory.title')}
                    description={t('commerce.inventory.subtitle', {
                        count: formatNumber(kpis.variants),
                    })}
                    actions={
                        can.manage ? (
                            <>
                                <Button
                                    variant="secondary"
                                    asChild
                                    className="max-md:hidden"
                                >
                                    <Link href={importMethod().url}>
                                        <Upload />
                                        {t('commerce.inventory.csv_update')}
                                    </Link>
                                </Button>
                                <Button
                                    leadingIcon={<Plus />}
                                    onClick={() =>
                                        items.data[0] &&
                                        openAdjust(items.data[0].product_id)
                                    }
                                    disabled={items.data.length === 0}
                                >
                                    {t('commerce.adjust.title')}
                                </Button>
                            </>
                        ) : null
                    }
                />

                <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                    <KpiCard
                        label={t('commerce.inventory.kpi.on_hand')}
                        value={formatNumber(kpis.on_hand)}
                        icon={<Package />}
                        delta={`${kpis.on_hand_delta_7d > 0 ? '+' : ''}${formatNumber(kpis.on_hand_delta_7d)}`}
                        trend={
                            kpis.on_hand_delta_7d > 0
                                ? 'up'
                                : kpis.on_hand_delta_7d < 0
                                  ? 'down'
                                  : 'neutral'
                        }
                        comparison={t('commerce.inventory.kpi.in_variants', {
                            count: formatNumber(kpis.variants),
                        })}
                    />
                    <KpiCard
                        label={t('commerce.inventory.kpi.value')}
                        value={formatBDT(kpis.stock_value_minor)}
                        icon={<Tag />}
                        comparison={
                            kpis.cost_value_minor > 0
                                ? t('commerce.inventory.kpi.at_cost', {
                                      amount: formatBDT(kpis.cost_value_minor),
                                  })
                                : undefined
                        }
                    />
                    <KpiCard
                        label={t('commerce.inventory.kpi.low')}
                        value={formatNumber(kpis.low_stock)}
                        icon={<AlertTriangle />}
                        iconTone="warning"
                        comparison={t('commerce.inventory.kpi.out', {
                            count: formatNumber(kpis.out_of_stock),
                        })}
                    />
                    <KpiCard
                        label={t('commerce.inventory.kpi.reserved')}
                        value={formatNumber(kpis.reserved)}
                        icon={<Clock />}
                        comparison={t(
                            'commerce.inventory.kpi.reserved_orders',
                            { count: formatNumber(kpis.reserved_orders) },
                        )}
                    />
                </div>

                {demand.customers > 0 ? (
                    <div className="flex flex-wrap items-center gap-4 rounded-lg border border-[var(--accent-subtle)] bg-accent-subtle/60 p-5">
                        <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-surface text-accent-text shadow-xs">
                            <Sparkles className="size-6" />
                        </span>
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-title text-accent-text">
                                {t('commerce.inventory.demand_title', {
                                    customers: formatNumber(demand.customers),
                                    variants: formatNumber(
                                        demand.variants.length,
                                    ),
                                })}
                                <span className="text-caption">
                                    {t('commerce.inventory.ai_insight')}
                                </span>
                            </div>
                            <p className="mt-1 text-body-sm text-secondary">
                                {demand.variants
                                    .map(
                                        (d) =>
                                            `${d.product_name}${d.variant_title ? ` (${d.variant_title})` : ''} ${t('commerce.inventory.n_people', { count: formatNumber(d.waiting) })}`,
                                    )
                                    .join(' · ')}
                                {' — '}
                                {t('commerce.inventory.demand_hint')}
                            </p>
                        </div>
                        <Button
                            variant="secondary"
                            onClick={() => apply({ tab: 'out' })}
                        >
                            {t('commerce.inventory.show_out')}
                        </Button>
                    </div>
                ) : null}

                <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
                    <div className="flex min-w-0 flex-col gap-0 rounded-lg border border-default bg-surface shadow-xs">
                        <Tabs
                            value={active}
                            onValueChange={(v) => apply({ tab: v })}
                            className="px-5"
                        >
                            <TabsList className="overflow-x-auto">
                                {TABS.map((k) => (
                                    <TabsTrigger
                                        key={k}
                                        value={k}
                                        count={formatNumber(counts[k] ?? 0)}
                                    >
                                        {t(`commerce.inventory.tab.${k}`)}
                                    </TabsTrigger>
                                ))}
                            </TabsList>
                        </Tabs>
                        <div className="flex flex-wrap gap-3 border-t border-subtle px-5 py-3">
                            <SearchInput
                                size="sm"
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                onClear={() => setQ('')}
                                placeholder={t('commerce.inventory.search')}
                                aria-label={t('commerce.inventory.search')}
                                containerClassName="min-w-48 flex-1"
                            />
                            <Select
                                value={filters.category_id ?? 'all'}
                                onValueChange={(v) => apply({ category_id: v })}
                            >
                                <SelectTrigger
                                    size="sm"
                                    className="w-44"
                                    aria-label={t('commerce.products.category')}
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">
                                        {t('commerce.products.category_all')}
                                    </SelectItem>
                                    {categories.map((c) => (
                                        <SelectItem key={c.id} value={c.id}>
                                            {c.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Select
                                value={filters.sort ?? 'low_first'}
                                onValueChange={(v) => apply({ sort: v })}
                            >
                                <SelectTrigger
                                    size="sm"
                                    className="w-48"
                                    aria-label={t('commerce.common.sort')}
                                >
                                    <SelectValue>
                                        {t(
                                            `commerce.inventory.sort.${filters.sort ?? 'low_first'}`,
                                        )}
                                    </SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                    {['low_first', 'name', 'on_hand'].map(
                                        (s) => (
                                            <SelectItem key={s} value={s}>
                                                {t(
                                                    `commerce.inventory.sort.${s}`,
                                                )}
                                            </SelectItem>
                                        ),
                                    )}
                                </SelectContent>
                            </Select>
                        </div>
                        {items.data.length === 0 ? (
                            <EmptyState
                                className="py-14"
                                icon={<Boxes />}
                                title={
                                    filters.q || filters.tab
                                        ? t('commerce.inventory.empty_filtered')
                                        : t('commerce.inventory.empty')
                                }
                                description={t('commerce.inventory.empty_hint')}
                            />
                        ) : (
                            <>
                                <TableContainer className="rounded-none border-x-0 border-b-0 shadow-none">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>
                                                    {t(
                                                        'commerce.inventory.col.product',
                                                    )}
                                                </TableHead>
                                                <TableHead align="end">
                                                    {t(
                                                        'commerce.inventory.col.on_hand',
                                                    )}
                                                </TableHead>
                                                <TableHead
                                                    align="end"
                                                    className="max-md:hidden"
                                                >
                                                    {t(
                                                        'commerce.inventory.col.reserved',
                                                    )}
                                                </TableHead>
                                                <TableHead className="max-md:hidden">
                                                    {t(
                                                        'commerce.inventory.col.available',
                                                    )}
                                                </TableHead>
                                                <TableHead>
                                                    {t(
                                                        'commerce.inventory.col.status',
                                                    )}
                                                </TableHead>
                                                {can.manage ? (
                                                    <TableHead>
                                                        {t(
                                                            'commerce.inventory.col.adjust',
                                                        )}
                                                    </TableHead>
                                                ) : null}
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {items.data.map((it) => {
                                                const pct =
                                                    it.reorder_level > 0
                                                        ? Math.min(
                                                              100,
                                                              (it.available /
                                                                  (it.reorder_level *
                                                                      4)) *
                                                                  100,
                                                          )
                                                        : it.available > 0
                                                          ? 100
                                                          : 0;

                                                return (
                                                    <TableRow key={it.id}>
                                                        <TableCell>
                                                            <button
                                                                type="button"
                                                                className="flex items-center gap-3 text-start"
                                                                onClick={() =>
                                                                    can.manage &&
                                                                    openAdjust(
                                                                        it.product_id,
                                                                    )
                                                                }
                                                            >
                                                                <ProductThumb
                                                                    url={
                                                                        it.image_url
                                                                    }
                                                                    seed={
                                                                        it.product_name
                                                                    }
                                                                />
                                                                <span className="min-w-0">
                                                                    <span className="block max-w-44 truncate text-label text-primary">
                                                                        {
                                                                            it.product_name
                                                                        }
                                                                    </span>
                                                                    <span className="block max-w-44 truncate text-caption text-tertiary">
                                                                        {[
                                                                            it.title,
                                                                            it.sku,
                                                                        ]
                                                                            .filter(
                                                                                Boolean,
                                                                            )
                                                                            .join(
                                                                                ' · ',
                                                                            )}
                                                                    </span>
                                                                </span>
                                                            </button>
                                                        </TableCell>
                                                        <TableCell
                                                            align="end"
                                                            className="tabular"
                                                        >
                                                            {formatNumber(
                                                                it.stock_qty,
                                                            )}
                                                        </TableCell>
                                                        <TableCell
                                                            align="end"
                                                            className="text-secondary tabular max-md:hidden"
                                                        >
                                                            {formatNumber(
                                                                it.reserved_qty,
                                                            )}
                                                        </TableCell>
                                                        <TableCell className="max-md:hidden">
                                                            <div className="flex w-24 flex-col gap-1">
                                                                <span
                                                                    className={cn(
                                                                        'text-label tabular',
                                                                        it.available <=
                                                                            0
                                                                            ? 'text-danger-text'
                                                                            : 'text-primary',
                                                                    )}
                                                                >
                                                                    {formatNumber(
                                                                        it.available,
                                                                    )}
                                                                </span>
                                                                <span className="h-1 w-full overflow-hidden rounded-full bg-muted">
                                                                    <span
                                                                        className={cn(
                                                                            'block h-full rounded-full',
                                                                            it.stock_status ===
                                                                                'out'
                                                                                ? 'bg-danger'
                                                                                : it.stock_status ===
                                                                                    'low'
                                                                                  ? 'bg-warning'
                                                                                  : 'bg-success',
                                                                        )}
                                                                        style={{
                                                                            width: `${pct}%`,
                                                                        }}
                                                                    />
                                                                </span>
                                                                <span className="text-caption text-tertiary">
                                                                    {t(
                                                                        'commerce.inventory.cover',
                                                                        {
                                                                            days:
                                                                                it.days_of_cover ===
                                                                                null
                                                                                    ? '—'
                                                                                    : `~${formatNumber(it.days_of_cover)}`,
                                                                            reorder:
                                                                                formatNumber(
                                                                                    it.reorder_level,
                                                                                ),
                                                                        },
                                                                    )}
                                                                </span>
                                                            </div>
                                                        </TableCell>
                                                        <TableCell>
                                                            <div className="flex flex-col items-start gap-1">
                                                                <StockBadge
                                                                    state={
                                                                        it.stock_status
                                                                    }
                                                                />
                                                                {it.waitlist_count >
                                                                0 ? (
                                                                    <span className="text-caption text-brand-text">
                                                                        {t(
                                                                            'commerce.inventory.waiting',
                                                                            {
                                                                                count: formatNumber(
                                                                                    it.waitlist_count,
                                                                                ),
                                                                            },
                                                                        )}
                                                                    </span>
                                                                ) : null}
                                                            </div>
                                                        </TableCell>
                                                        {can.manage ? (
                                                            <TableCell>
                                                                {it.track_stock ? (
                                                                    <QtyStepper
                                                                        value={
                                                                            pending[
                                                                                it
                                                                                    .id
                                                                            ] ??
                                                                            it.stock_qty
                                                                        }
                                                                        min={0}
                                                                        label={`${it.product_name} ${it.title}`}
                                                                        onChange={(
                                                                            v,
                                                                        ) =>
                                                                            step(
                                                                                it,
                                                                                v,
                                                                            )
                                                                        }
                                                                    />
                                                                ) : (
                                                                    <span className="text-caption text-tertiary">
                                                                        —
                                                                    </span>
                                                                )}
                                                            </TableCell>
                                                        ) : null}
                                                    </TableRow>
                                                );
                                            })}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                                <div className="border-t border-subtle px-5 py-3">
                                    <ListPagination
                                        page={items}
                                        only={['items', 'filters']}
                                    />
                                </div>
                            </>
                        )}
                    </div>

                    <div className="flex flex-col gap-6">
                        <Card elevation="xs">
                            <CardHeader>
                                <CardTitles>
                                    <CardTitle>
                                        {t('commerce.inventory.movements')}
                                    </CardTitle>
                                    <CardDescription>
                                        {t('commerce.inventory.movements_hint')}
                                    </CardDescription>
                                </CardTitles>
                            </CardHeader>
                            {movements.length === 0 ? (
                                <p className="text-body-sm text-tertiary">
                                    {t('commerce.inventory.no_movements')}
                                </p>
                            ) : (
                                <ul className="flex flex-col divide-y divide-subtle">
                                    {movements.map((m) => (
                                        <li
                                            key={m.id}
                                            className="flex gap-3 py-3"
                                        >
                                            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-subtle text-secondary">
                                                {m.delta >= 0 ? (
                                                    <ArrowDownLeft className="size-4" />
                                                ) : (
                                                    <ArrowUpRight className="size-4" />
                                                )}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <div className="text-label text-primary">
                                                    {m.order_number
                                                        ? t(
                                                              'commerce.inventory.movement_order',
                                                              {
                                                                  reason: t(
                                                                      `commerce.reason.${m.reason}`,
                                                                  ),
                                                                  number: formatNumber(
                                                                      m.order_number,
                                                                  ),
                                                              },
                                                          )
                                                        : t(
                                                              `commerce.reason.${m.reason}`,
                                                          )}
                                                </div>
                                                <div className="truncate text-body-sm text-secondary">
                                                    {m.product_name}
                                                    {m.variant_title
                                                        ? ` (${m.variant_title})`
                                                        : ''}
                                                </div>
                                                <div className="text-caption text-tertiary">
                                                    {m.actor_name ??
                                                        t(
                                                            `commerce.orders.actor.${m.actor_type}`,
                                                        )}{' '}
                                                    ·{' '}
                                                    {formatRelativeShort(
                                                        m.created_at,
                                                    )}
                                                </div>
                                            </div>
                                            <span
                                                className={cn(
                                                    'h-6 shrink-0 rounded-full px-2 text-label-sm leading-6 tabular',
                                                    m.delta > 0
                                                        ? 'bg-success-subtle text-success-text'
                                                        : m.delta < 0
                                                          ? 'bg-danger-subtle text-danger-text'
                                                          : 'bg-subtle text-secondary',
                                                )}
                                            >
                                                {m.delta === 0
                                                    ? `${m.reserved_delta > 0 ? '+' : ''}${formatNumber(m.reserved_delta)}R`
                                                    : `${m.delta > 0 ? '+' : ''}${formatNumber(m.delta)}`}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>

                        <Card elevation="xs">
                            <CardTitles>
                                <CardTitle>
                                    {t('commerce.inventory.rules')}
                                </CardTitle>
                                <CardDescription>
                                    {t('commerce.inventory.rules_hint')}
                                </CardDescription>
                            </CardTitles>
                            <ul className="flex flex-col divide-y divide-subtle">
                                {RULES.map((r) => (
                                    <li key={r} className="py-3">
                                        <Switch
                                            labelPosition="start"
                                            checked={Boolean(
                                                settings.stock_rules[r],
                                            )}
                                            disabled={!can.manage}
                                            onCheckedChange={(v) =>
                                                toggleRule(r, v)
                                            }
                                            label={t(
                                                `commerce.inventory.rule.${r}`,
                                            )}
                                            description={t(
                                                `commerce.inventory.rule.${r}_hint`,
                                            )}
                                        />
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    </div>
                </div>
            </div>

            <AdjustStockSheet
                product={adjustProduct}
                onClose={() => openAdjust(null)}
            />
        </>
    );
}

Inventory.layout = () => ({
    breadcrumbs: [
        { label: translate('commerce.nav.orders_products') },
        { label: translate('commerce.nav.inventory') },
    ],
    content: 'wide',
});
