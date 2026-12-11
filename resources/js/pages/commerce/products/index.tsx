import { Head, Link, router } from '@inertiajs/react';
import {
    Copy,
    FileText,
    LayoutGrid,
    MoreHorizontal,
    Package,
    Plus,
    Settings2,
    Sparkles,
    Tag,
    Trash2,
} from 'lucide-react';
import * as React from 'react';
import { ListPagination } from '@/components/commerce/list-pagination';
import { ProductThumb } from '@/components/commerce/product-thumb';
import { StockBadge } from '@/components/commerce/stock-badge';
import type { Category, Paginated, Product } from '@/components/commerce/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Progress } from '@/components/ui/progress';
import { SearchInput } from '@/components/ui/search-input';
import { SegmentedControl } from '@/components/ui/segmented-control';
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
    TableSelectCell,
    useRowSelection,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { t as translate, useT } from '@/i18n';
import { formatBDT, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { index as categoriesIndex } from '@/routes/commerce/categories';
import {
    bulk,
    create,
    destroy,
    duplicate,
    edit,
    importMethod,
    index,
} from '@/routes/commerce/products';

type Wrapped<T> = { data: T } | T;
type Filters = {
    q?: string;
    status?: string;
    stock?: string;
    category_id?: string;
    sort?: string;
    view?: string;
};
type Props = {
    products: Paginated<Product>;
    filters: Filters;
    counts: Record<string, number>;
    categories: Wrapped<Category[]>;
    plan: { used: number; limit: number; name: string };
    readiness?: {
        ready: number;
        total: number;
        missing: Record<string, number>;
        first_id: string | null;
    };
    can: { manage: boolean };
};

const TABS = ['all', 'in', 'low', 'out', 'draft'] as const;
type Tab = (typeof TABS)[number];

function unwrap<T>(v: Wrapped<T>): T {
    return v &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        'data' in (v as object)
        ? (v as { data: T }).data
        : (v as T);
}

function tabOf(f: Filters): Tab {
    if (f.status === 'draft') {
        return 'draft';
    }

    return (f.stock as Tab) ?? 'all';
}

/** Products (Figma 34:107002; empty 34:117982 · limit 34:118549 · mobile 34:118745). */
export default function Products(props: Props) {
    const t = useT();
    const { products, filters, counts, plan, readiness, can } = props;
    const categories = unwrap(props.categories);
    const rows = products.data;
    const sel = useRowSelection(rows.map((p) => p.id));
    const [q, setQ] = React.useState(filters.q ?? '');
    const view = (filters.view ?? 'table') as 'table' | 'grid';
    const tab = tabOf(filters);
    const atLimit = plan.used >= plan.limit;
    const hasFilters = Boolean(
        filters.q || filters.category_id || filters.stock || filters.status,
    );

    const apply = (patch: Partial<Filters>) => {
        const next = Object.fromEntries(
            Object.entries({ ...filters, ...patch }).filter(
                ([, v]) => v && v !== 'all',
            ),
        );
        router.get(index().url, next, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    React.useEffect(() => {
        if ((filters.q ?? '') === q) {
            return;
        }

        const id = setTimeout(() => apply({ q }), 350);

        return () => clearTimeout(id);
    }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

    const bulkAction = (
        ids: string[],
        action: 'active' | 'draft' | 'archived' | 'delete',
    ) => {
        if (
            action === 'delete' &&
            !window.confirm(
                t('commerce.products.delete_confirm', {
                    count: formatNumber(ids.length),
                }),
            )
        ) {
            return;
        }

        router.post(
            bulk().url,
            { ids, action },
            { preserveScroll: true, onSuccess: () => sel.clear() },
        );
    };

    const aiLabel = (p: Product) => {
        const failing = p.ai_readiness?.checks.find((c) => !c.ok);

        return p.ai_readiness?.ready ? (
            <Badge tone="ai" size="sm" dot>
                {t('commerce.products.ai_ready')}
            </Badge>
        ) : (
            <Badge tone="warning" size="sm" dot>
                {t(`commerce.products.ai_missing.${failing?.key ?? 'basics'}`)}
            </Badge>
        );
    };

    const fixable = readiness ? readiness.total - readiness.ready : 0;

    return (
        <>
            <Head title={t('commerce.products.title')} />
            <div className="flex flex-col gap-6">
                <PageHeader
                    title={t('commerce.products.title')}
                    description={t('commerce.products.subtitle')}
                    actions={
                        can.manage ? (
                            <>
                                <Button
                                    variant="secondary"
                                    asChild
                                    className="max-md:hidden"
                                >
                                    <Link href={importMethod().url}>
                                        <FileText />
                                        {t('commerce.products.csv_import')}
                                    </Link>
                                </Button>
                                {atLimit ? (
                                    <Button
                                        leadingIcon={<Plus />}
                                        disabled
                                        title={t(
                                            'commerce.products.limit_reached',
                                        )}
                                    >
                                        {t('commerce.products.new')}
                                    </Button>
                                ) : (
                                    <Button asChild>
                                        <Link href={create().url}>
                                            <Plus />
                                            {t('commerce.products.new')}
                                        </Link>
                                    </Button>
                                )}
                            </>
                        ) : null
                    }
                />

                <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
                    <div
                        className={cn(
                            'flex flex-col gap-3 rounded-lg border bg-surface p-5 shadow-xs',
                            atLimit ? 'border-warning' : 'border-default',
                        )}
                    >
                        <div className="flex items-center gap-2">
                            <span className="flex-1 text-label text-secondary">
                                {t('commerce.products.plan_limit')}
                            </span>
                            <Badge tone="brand" size="sm">
                                {plan.name}
                            </Badge>
                        </div>
                        <div className="flex items-baseline gap-1.5">
                            <span className="text-h1 text-primary tabular">
                                {formatNumber(plan.used)}
                            </span>
                            <span className="text-body-sm text-secondary">
                                /{' '}
                                {t('commerce.products.n_products', {
                                    count: formatNumber(plan.limit),
                                })}
                            </span>
                        </div>
                        <Progress
                            value={Math.min(
                                100,
                                (plan.used / Math.max(1, plan.limit)) * 100,
                            )}
                            tone={
                                atLimit
                                    ? 'danger'
                                    : plan.used / plan.limit > 0.8
                                      ? 'warning'
                                      : 'brand'
                            }
                            aria-label={t('commerce.products.plan_limit')}
                        />
                        {atLimit ? (
                            <p className="text-caption text-warning-text">
                                {t('commerce.products.limit_hint')}
                            </p>
                        ) : null}
                    </div>
                    {readiness && readiness.total > 0 ? (
                        <div className="flex flex-wrap items-center gap-4 rounded-lg bg-accent-subtle p-5">
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 text-title text-accent-text">
                                    <Sparkles className="size-5" />
                                    {t('commerce.products.readiness_title', {
                                        ready: formatNumber(readiness.ready),
                                        total: formatNumber(readiness.total),
                                    })}
                                </div>
                                <p className="mt-1 text-body-sm text-accent-text/90">
                                    {fixable > 0
                                        ? t(
                                              'commerce.products.readiness_hint',
                                              { count: formatNumber(fixable) },
                                          )
                                        : t('commerce.products.readiness_done')}
                                </p>
                            </div>
                            {fixable > 0 && readiness.first_id && can.manage ? (
                                <Button variant="secondary" asChild>
                                    <Link href={edit(readiness.first_id).url}>
                                        <Sparkles />
                                        {t('commerce.products.fix_n', {
                                            count: formatNumber(fixable),
                                        })}
                                    </Link>
                                </Button>
                            ) : null}
                        </div>
                    ) : null}
                </div>

                <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
                    <nav
                        className="flex h-fit flex-col gap-1 rounded-lg border border-default bg-surface p-2 shadow-xs max-lg:hidden"
                        aria-label={t('commerce.products.categories')}
                    >
                        <span className="px-2 pt-2 pb-1 text-caption text-tertiary">
                            {t('commerce.products.categories')}
                        </span>
                        <CategoryLink
                            active={!filters.category_id}
                            icon={<Package />}
                            label={t('commerce.products.all_products')}
                            count={counts.all ?? 0}
                            onClick={() => apply({ category_id: undefined })}
                        />
                        {categories.map((c) => (
                            <CategoryLink
                                key={c.id}
                                active={filters.category_id === c.id}
                                icon={<Tag />}
                                label={c.name}
                                count={c.products_count ?? 0}
                                onClick={() => apply({ category_id: c.id })}
                            />
                        ))}
                        {can.manage ? (
                            <Link
                                href={categoriesIndex().url}
                                className="mt-1 flex items-center justify-center gap-2 border-t border-subtle px-2 pt-3 pb-2 text-label-sm text-secondary hover:text-primary"
                            >
                                <Settings2 className="size-4" />
                                {t('commerce.products.manage_categories')}
                            </Link>
                        ) : null}
                    </nav>

                    <div className="flex min-w-0 flex-col gap-4">
                        <Tabs
                            value={tab}
                            onValueChange={(v) =>
                                apply(
                                    v === 'draft'
                                        ? { status: 'draft', stock: undefined }
                                        : {
                                              stock:
                                                  v === 'all' ? undefined : v,
                                              status: undefined,
                                          },
                                )
                            }
                        >
                            <div className="overflow-x-auto border-b border-default">
                                <TabsList>
                                    {TABS.map((k) => (
                                        <TabsTrigger
                                            key={k}
                                            value={k}
                                            count={formatNumber(counts[k] ?? 0)}
                                        >
                                            {t(`commerce.products.tab.${k}`)}
                                        </TabsTrigger>
                                    ))}
                                </TabsList>
                            </div>
                        </Tabs>

                        <div className="flex flex-wrap items-center gap-3">
                            <SearchInput
                                size="sm"
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                onClear={() => setQ('')}
                                placeholder={t('commerce.products.search')}
                                aria-label={t('commerce.products.search')}
                                containerClassName="w-full sm:w-64"
                            />
                            <Select
                                value={filters.category_id ?? 'all'}
                                onValueChange={(v) => apply({ category_id: v })}
                            >
                                <SelectTrigger
                                    size="sm"
                                    className="w-40 lg:hidden"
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
                                value={filters.sort ?? 'newest'}
                                onValueChange={(v) =>
                                    apply({
                                        sort: v === 'newest' ? undefined : v,
                                    })
                                }
                            >
                                <SelectTrigger
                                    size="sm"
                                    className="w-48"
                                    aria-label={t('commerce.common.sort')}
                                >
                                    <SelectValue>
                                        {t(
                                            `commerce.products.sort.${filters.sort ?? 'newest'}`,
                                        )}
                                    </SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                    {[
                                        'newest',
                                        'oldest',
                                        'name',
                                        'price_asc',
                                        'price_desc',
                                        'stock',
                                    ].map((s) => (
                                        <SelectItem key={s} value={s}>
                                            {t(`commerce.products.sort.${s}`)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <SegmentedControl
                                className="ms-auto"
                                size="sm"
                                label={t('commerce.products.view')}
                                value={view}
                                onValueChange={(v) =>
                                    apply({
                                        view: v === 'table' ? undefined : v,
                                    })
                                }
                                options={[
                                    {
                                        value: 'table',
                                        label: t(
                                            'commerce.products.view_table',
                                        ),
                                    },
                                    {
                                        value: 'grid',
                                        label: t('commerce.products.view_grid'),
                                    },
                                ]}
                            />
                        </div>

                        {sel.count > 0 ? (
                            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-brand-subtle px-4 py-2">
                                <span className="me-auto text-label text-brand-text">
                                    {t('commerce.products.selected', {
                                        count: formatNumber(sel.count),
                                    })}
                                </span>
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() =>
                                        bulkAction([...sel.selected], 'active')
                                    }
                                >
                                    {t('commerce.products.publish')}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() =>
                                        bulkAction([...sel.selected], 'draft')
                                    }
                                >
                                    {t('commerce.products.unpublish')}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() =>
                                        bulkAction(
                                            [...sel.selected],
                                            'archived',
                                        )
                                    }
                                >
                                    {t('commerce.products.archive')}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="danger-ghost"
                                    leadingIcon={<Trash2 />}
                                    onClick={() =>
                                        bulkAction([...sel.selected], 'delete')
                                    }
                                >
                                    {t('core.common.delete')}
                                </Button>
                            </div>
                        ) : null}

                        {rows.length === 0 ? (
                            <div className="rounded-lg border border-default bg-surface py-16">
                                <EmptyState
                                    icon={<LayoutGrid />}
                                    tone="brand"
                                    title={
                                        hasFilters
                                            ? t(
                                                  'commerce.products.empty_filtered',
                                              )
                                            : t('commerce.products.empty_title')
                                    }
                                    description={
                                        hasFilters
                                            ? t(
                                                  'commerce.products.empty_filtered_hint',
                                              )
                                            : t('commerce.products.empty_hint')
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
                                                {t(
                                                    'commerce.common.clear_filters',
                                                )}
                                            </Button>
                                        ) : can.manage ? (
                                            <>
                                                <Button
                                                    variant="secondary"
                                                    asChild
                                                >
                                                    <Link
                                                        href={
                                                            importMethod().url
                                                        }
                                                    >
                                                        <FileText />
                                                        {t(
                                                            'commerce.products.csv_import',
                                                        )}
                                                    </Link>
                                                </Button>
                                                <Button asChild>
                                                    <Link href={create().url}>
                                                        <Plus />
                                                        {t(
                                                            'commerce.products.new',
                                                        )}
                                                    </Link>
                                                </Button>
                                            </>
                                        ) : null
                                    }
                                />
                            </div>
                        ) : view === 'grid' ? (
                            <>
                                <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
                                    {rows.map((p) => (
                                        <li key={p.id}>
                                            <Link
                                                href={edit(p.id).url}
                                                className="flex h-full flex-col overflow-hidden rounded-lg border border-default bg-surface shadow-xs hover:border-strong"
                                            >
                                                <ProductThumb
                                                    url={p.image_url}
                                                    seed={p.name}
                                                    className="aspect-square size-auto w-full rounded-none border-0"
                                                />
                                                <div className="flex flex-1 flex-col gap-1 p-3">
                                                    <span className="line-clamp-2 text-label text-primary">
                                                        {p.name}
                                                    </span>
                                                    <span className="text-label text-primary tabular">
                                                        {p.price_minor !== null
                                                            ? formatBDT(
                                                                  p.price_minor,
                                                              )
                                                            : '—'}
                                                    </span>
                                                    <div className="mt-auto flex flex-wrap gap-1 pt-1">
                                                        <StockBadge
                                                            state={
                                                                p.status ===
                                                                'draft'
                                                                    ? 'draft'
                                                                    : (p.stock
                                                                          ?.state ??
                                                                      'untracked')
                                                            }
                                                        />
                                                    </div>
                                                </div>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                                <ListPagination page={products} />
                            </>
                        ) : (
                            <TableContainer>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            {can.manage ? (
                                                <TableSelectCell
                                                    as="th"
                                                    checked={sel.headerState}
                                                    onCheckedChange={
                                                        sel.toggleAll
                                                    }
                                                    label={t(
                                                        'commerce.common.select_all',
                                                    )}
                                                />
                                            ) : null}
                                            <TableHead>
                                                {t(
                                                    'commerce.products.col.product',
                                                )}
                                            </TableHead>
                                            <TableHead className="max-md:hidden">
                                                {t(
                                                    'commerce.products.col.variants',
                                                )}
                                            </TableHead>
                                            <TableHead>
                                                {t(
                                                    'commerce.products.col.price',
                                                )}
                                            </TableHead>
                                            <TableHead>
                                                {t(
                                                    'commerce.products.col.stock',
                                                )}
                                            </TableHead>
                                            <TableHead className="max-md:hidden">
                                                {t('commerce.products.col.ai')}
                                            </TableHead>
                                            <TableHead className="max-md:hidden">
                                                {t(
                                                    'commerce.products.col.active',
                                                )}
                                            </TableHead>
                                            <TableHead className="w-12">
                                                <span className="sr-only">
                                                    {t(
                                                        'commerce.common.actions',
                                                    )}
                                                </span>
                                            </TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {rows.map((p) => (
                                            <TableRow
                                                key={p.id}
                                                selected={sel.isSelected(p.id)}
                                            >
                                                {can.manage ? (
                                                    <TableSelectCell
                                                        checked={sel.isSelected(
                                                            p.id,
                                                        )}
                                                        onCheckedChange={(v) =>
                                                            sel.toggle(p.id, v)
                                                        }
                                                        label={p.name}
                                                    />
                                                ) : null}
                                                <TableCell>
                                                    <Link
                                                        href={edit(p.id).url}
                                                        className="flex items-center gap-3"
                                                    >
                                                        <ProductThumb
                                                            url={p.image_url}
                                                            seed={p.name}
                                                            size="lg"
                                                        />
                                                        <span className="min-w-0">
                                                            <span className="block max-w-48 truncate text-label text-primary hover:underline">
                                                                {p.name}
                                                            </span>
                                                            <span className="block text-caption text-tertiary">
                                                                {p.sku ?? '—'}
                                                            </span>
                                                        </span>
                                                    </Link>
                                                </TableCell>
                                                <TableCell className="max-md:hidden">
                                                    <div className="text-body-sm text-primary">
                                                        {t(
                                                            'commerce.products.n_variants',
                                                            {
                                                                count: formatNumber(
                                                                    p.variant_count ??
                                                                        0,
                                                                ),
                                                            },
                                                        )}
                                                    </div>
                                                    <div className="max-w-36 truncate text-caption text-tertiary">
                                                        {[
                                                            ...new Set(
                                                                (
                                                                    p.variants ??
                                                                    []
                                                                )
                                                                    .map(
                                                                        (v) =>
                                                                            Object.values(
                                                                                v.options,
                                                                            )[0],
                                                                    )
                                                                    .filter(
                                                                        Boolean,
                                                                    ),
                                                            ),
                                                        ].join(', ')}
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <span className="text-label text-primary tabular">
                                                        {p.price_minor !== null
                                                            ? formatBDT(
                                                                  p.price_minor,
                                                              )
                                                            : '—'}
                                                    </span>
                                                    {p.compare_at_price_minor ? (
                                                        <span className="ms-1.5 text-caption text-tertiary tabular line-through">
                                                            {formatBDT(
                                                                p.compare_at_price_minor,
                                                            )}
                                                        </span>
                                                    ) : null}
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex items-center gap-2">
                                                        <span className="w-8 text-end text-body-sm tabular">
                                                            {formatNumber(
                                                                p.stock
                                                                    ?.available ??
                                                                    0,
                                                            )}
                                                        </span>
                                                        <StockBadge
                                                            state={
                                                                p.status ===
                                                                'draft'
                                                                    ? 'draft'
                                                                    : (p.stock
                                                                          ?.state ??
                                                                      'untracked')
                                                            }
                                                        />
                                                    </div>
                                                </TableCell>
                                                <TableCell className="max-md:hidden">
                                                    {aiLabel(p)}
                                                </TableCell>
                                                <TableCell className="max-md:hidden">
                                                    <Switch
                                                        checked={
                                                            p.status ===
                                                            'active'
                                                        }
                                                        disabled={
                                                            !can.manage ||
                                                            p.status ===
                                                                'archived'
                                                        }
                                                        onCheckedChange={(v) =>
                                                            bulkAction(
                                                                [p.id],
                                                                v
                                                                    ? 'active'
                                                                    : 'draft',
                                                            )
                                                        }
                                                        aria-label={t(
                                                            'commerce.products.col.active',
                                                        )}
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
                                                                        edit(
                                                                            p.id,
                                                                        ).url
                                                                    }
                                                                >
                                                                    {t(
                                                                        'core.common.edit',
                                                                    )}
                                                                </Link>
                                                            </DropdownMenuItem>
                                                            {can.manage ? (
                                                                <>
                                                                    <DropdownMenuItem
                                                                        onSelect={() =>
                                                                            router.post(
                                                                                duplicate(
                                                                                    p.id,
                                                                                )
                                                                                    .url,
                                                                            )
                                                                        }
                                                                    >
                                                                        <Copy className="size-4" />
                                                                        {t(
                                                                            'commerce.products.duplicate',
                                                                        )}
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuItem
                                                                        onSelect={() =>
                                                                            bulkAction(
                                                                                [
                                                                                    p.id,
                                                                                ],
                                                                                p.status ===
                                                                                    'archived'
                                                                                    ? 'draft'
                                                                                    : 'archived',
                                                                            )
                                                                        }
                                                                    >
                                                                        {p.status ===
                                                                        'archived'
                                                                            ? t(
                                                                                  'commerce.products.unarchive',
                                                                              )
                                                                            : t(
                                                                                  'commerce.products.archive',
                                                                              )}
                                                                    </DropdownMenuItem>
                                                                    <DropdownMenuSeparator />
                                                                    <DropdownMenuItem
                                                                        destructive
                                                                        onSelect={() =>
                                                                            window.confirm(
                                                                                t(
                                                                                    'commerce.products.delete_confirm',
                                                                                    {
                                                                                        count: formatNumber(
                                                                                            1,
                                                                                        ),
                                                                                    },
                                                                                ),
                                                                            ) &&
                                                                            router.delete(
                                                                                destroy(
                                                                                    p.id,
                                                                                )
                                                                                    .url,
                                                                                {
                                                                                    preserveScroll: true,
                                                                                },
                                                                            )
                                                                        }
                                                                    >
                                                                        <Trash2 className="size-4" />
                                                                        {t(
                                                                            'core.common.delete',
                                                                        )}
                                                                    </DropdownMenuItem>
                                                                </>
                                                            ) : null}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                                <div className="border-t border-default px-4 py-3">
                                    <ListPagination page={products} />
                                </div>
                            </TableContainer>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}

function CategoryLink({
    active,
    icon,
    label,
    count,
    onClick,
}: {
    active: boolean;
    icon: React.ReactNode;
    label: string;
    count: number;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-current={active ? 'true' : undefined}
            className={cn(
                'flex h-10 items-center gap-2.5 rounded-md px-2.5 text-start text-label [&_svg]:size-4',
                active
                    ? 'bg-brand-subtle text-brand-text'
                    : 'text-primary hover:bg-hover',
            )}
        >
            {icon}
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <span className="text-caption text-tertiary tabular">
                {formatNumber(count)}
            </span>
        </button>
    );
}

Products.layout = () => ({
    breadcrumbs: [
        { label: translate('commerce.nav.orders_products') },
        { label: translate('commerce.nav.products') },
    ],
    content: 'wide',
});
