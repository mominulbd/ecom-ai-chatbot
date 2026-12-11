import { Head, Link, router } from '@inertiajs/react';
import {
    Clock,
    Download,
    Repeat,
    Search,
    ShieldAlert,
    Star,
    User,
    Users,
    Wallet,
} from 'lucide-react';
import * as React from 'react';
import type { Contact, Paginated, Tag } from '@/components/inbox/types';
import { channelKind } from '@/components/inbox/utils';
import {
    Avatar,
    Button,
    ChannelLogo,
    EmptyState,
    KpiCard,
    PageHeader,
    SearchInput,
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui';
import { t as translate, useT } from '@/i18n';
import {
    formatBDT,
    formatNumber,
    formatPercent,
    formatRelativeShort,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { exportMethod, index, show } from '@/routes/inbox/customers';

type Filters = {
    q?: string;
    channel?: string;
    tag_id?: string;
    view?: string;
    district?: string;
    lead_stage?: string;
    min_orders?: string;
};
type Props = {
    filters: Filters;
    contacts: Paginated<Contact>;
    stats: {
        total: number;
        new_30d: number;
        repeat: number;
        repeat_rate: number;
        avg_ltv_minor: number;
        risky: number;
    };
    views: Record<'all' | 'mine' | 'new_7d' | 'awaiting_reply', number>;
    tags: Tag[];
    can: { export: boolean };
};

const ANY = '__any';
const VIEWS = [
    ['all', Users],
    ['mine', User],
    ['new_7d', Star],
    ['awaiting_reply', Clock],
] as const;

function clean(f: Filters): Record<string, string> {
    return Object.fromEntries(
        Object.entries(f).filter(([, v]) => v && v !== ANY),
    ) as Record<string, string>;
}

function SuccessPill({ rate }: { rate: number | null | undefined }) {
    if (rate == null) {
        return <span className="text-tertiary">—</span>;
    }

    const tone =
        rate >= 0.8
            ? 'bg-success-subtle text-success-text'
            : rate >= 0.6
              ? 'bg-warning-subtle text-warning-text'
              : 'bg-danger-subtle text-danger-text';

    return (
        <span
            className={cn(
                'inline-flex h-6 items-center rounded-full px-2 text-label-sm tabular',
                tone,
            )}
        >
            {formatPercent(rate, undefined, { ratio: true })}
        </span>
    );
}

/** Customers list (Figma 09 Contacts 34:141131). */
export default function CustomersIndex({
    filters,
    contacts,
    stats,
    views,
    tags,
    can,
}: Props) {
    const t = useT();
    const [items, setItems] = React.useState(contacts.data);
    const [cursor, setCursor] = React.useState(
        contacts.meta?.next_cursor ?? null,
    );
    const [loadingMore, setLoadingMore] = React.useState(false);
    const appending = React.useRef(false);
    const [q, setQ] = React.useState(filters.q ?? '');
    const view = filters.view ?? 'all';

    React.useEffect(() => {
        setItems((prev) =>
            appending.current
                ? [
                      ...prev,
                      ...contacts.data.filter(
                          (c) => !prev.some((p) => p.id === c.id),
                      ),
                  ]
                : contacts.data,
        );
        appending.current = false;
        setCursor(contacts.meta?.next_cursor ?? null);
    }, [contacts]);

    const apply = (f: Filters) =>
        router.get(
            index.url({ query: clean(f) }),
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );

    React.useEffect(() => {
        if ((filters.q ?? '') === q) {
            return;
        }

        const id = window.setTimeout(() => apply({ ...filters, q }), 350);

        return () => window.clearTimeout(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q]);

    const filtered = Boolean(
        filters.q || filters.channel || filters.tag_id || view !== 'all',
    );

    return (
        <>
            <Head title={t('inbox.customers.title')} />
            <PageHeader
                title={t('inbox.customers.title')}
                description={t('inbox.customers.subtitle')}
                actions={
                    can.export ? (
                        <Button variant="secondary" asChild>
                            <a
                                href={exportMethod.url({
                                    query: clean(filters),
                                })}
                            >
                                <Download />
                                {t('inbox.customers.export')}
                            </a>
                        </Button>
                    ) : null
                }
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                    label={t('inbox.customers.kpi_total')}
                    value={formatNumber(stats.total)}
                    icon={<Users />}
                    comparison={t('inbox.customers.kpi_total_hint', {
                        count: formatNumber(stats.new_30d),
                    })}
                />
                <KpiCard
                    label={t('inbox.customers.kpi_repeat')}
                    value={formatPercent(stats.repeat_rate, undefined, {
                        ratio: true,
                    })}
                    icon={<Repeat />}
                    iconTone="success"
                    comparison={t('inbox.customers.kpi_repeat_hint', {
                        count: formatNumber(stats.repeat),
                    })}
                />
                <KpiCard
                    label={t('inbox.customers.kpi_ltv')}
                    value={formatBDT(
                        Math.round(stats.avg_ltv_minor / 100) * 100,
                    )}
                    icon={<Wallet />}
                    iconTone="info"
                    comparison={t('inbox.customers.kpi_ltv_hint')}
                />
                <KpiCard
                    label={t('inbox.customers.kpi_risky')}
                    value={formatNumber(stats.risky)}
                    icon={<ShieldAlert />}
                    iconTone="danger"
                    comparison={t('inbox.customers.kpi_risky_hint')}
                />
            </div>
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
                <aside className="flex w-full shrink-0 flex-col gap-1 rounded-lg border border-default bg-surface p-2 lg:w-[232px]">
                    <div className="px-2 pt-2 pb-1 text-label-sm text-tertiary">
                        {t('inbox.customers.views')}
                    </div>
                    {VIEWS.map(([key, Icon]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() =>
                                apply({
                                    ...filters,
                                    view: key === 'all' ? undefined : key,
                                })
                            }
                            className={cn(
                                'flex h-9 items-center gap-2.5 rounded-md px-2 text-start text-body hover:bg-hover',
                                view === key
                                    ? 'bg-brand-subtle text-brand-text'
                                    : 'text-primary',
                            )}
                        >
                            <Icon className="size-4" />
                            <span className="flex-1 truncate">
                                {t(`inbox.customers.view_${key}`)}
                            </span>
                            <span className="text-label-sm text-tertiary tabular">
                                {formatNumber(views[key] ?? 0)}
                            </span>
                        </button>
                    ))}
                    {tags.length > 0 ? (
                        <>
                            <div className="px-2 pt-4 pb-1 text-label-sm text-tertiary">
                                {t('inbox.customers.tags')}
                            </div>
                            <div className="flex flex-wrap gap-1.5 px-2 pb-2">
                                {tags.map((tag) => (
                                    <button
                                        key={tag.id}
                                        type="button"
                                        onClick={() =>
                                            apply({
                                                ...filters,
                                                tag_id:
                                                    filters.tag_id === tag.id
                                                        ? undefined
                                                        : tag.id,
                                            })
                                        }
                                        className={cn(
                                            'h-6 rounded-full px-2 text-label-sm',
                                            filters.tag_id === tag.id
                                                ? 'bg-brand text-on-brand'
                                                : 'bg-subtle text-secondary hover:text-primary',
                                        )}
                                    >
                                        {tag.name}
                                    </button>
                                ))}
                            </div>
                        </>
                    ) : null}
                </aside>
                <div className="flex min-w-0 flex-1 flex-col gap-4">
                    <div className="flex flex-wrap items-center gap-3">
                        <SearchInput
                            containerClassName="w-full sm:w-64"
                            size="sm"
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                            onClear={() => setQ('')}
                            placeholder={t('inbox.customers.search')}
                        />
                        <Select
                            value={filters.channel ?? ANY}
                            onValueChange={(v) =>
                                apply({
                                    ...filters,
                                    channel: v === ANY ? undefined : v,
                                })
                            }
                        >
                            <SelectTrigger className="h-9 w-44">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ANY}>
                                    {t('inbox.customers.channel_filter', {
                                        value: t('inbox.customers.any'),
                                    })}
                                </SelectItem>
                                {['messenger', 'instagram', 'whatsapp'].map(
                                    (c) => (
                                        <SelectItem key={c} value={c}>
                                            {t(
                                                'inbox.customers.channel_filter',
                                                {
                                                    value: t(
                                                        `inbox.channel.${c}`,
                                                    ),
                                                },
                                            )}
                                        </SelectItem>
                                    ),
                                )}
                            </SelectContent>
                        </Select>
                        <Select
                            value={filters.tag_id ?? ANY}
                            onValueChange={(v) =>
                                apply({
                                    ...filters,
                                    tag_id: v === ANY ? undefined : v,
                                })
                            }
                        >
                            <SelectTrigger className="h-9 w-44">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ANY}>
                                    {t('inbox.customers.tag_filter', {
                                        value: t('inbox.customers.any'),
                                    })}
                                </SelectItem>
                                {tags.map((tag) => (
                                    <SelectItem key={tag.id} value={tag.id}>
                                        {t('inbox.customers.tag_filter', {
                                            value: tag.name,
                                        })}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    {items.length === 0 ? (
                        <div className="rounded-lg border border-default bg-surface">
                            <EmptyState
                                icon={filtered ? <Search /> : <Users />}
                                title={t(
                                    filtered
                                        ? 'inbox.customers.no_results'
                                        : 'inbox.customers.empty_title',
                                )}
                                description={
                                    filtered
                                        ? undefined
                                        : t('inbox.customers.empty_desc')
                                }
                                actions={
                                    filtered ? (
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            onClick={() => apply({})}
                                        >
                                            {t('inbox.list.reset')}
                                        </Button>
                                    ) : undefined
                                }
                            />
                        </div>
                    ) : (
                        <TableContainer>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>
                                            {t('inbox.customers.col_customer')}
                                        </TableHead>
                                        <TableHead>
                                            {t('inbox.customers.col_channels')}
                                        </TableHead>
                                        <TableHead>
                                            {t('inbox.customers.col_tags')}
                                        </TableHead>
                                        <TableHead align="end">
                                            {t('inbox.customers.col_orders')}
                                        </TableHead>
                                        <TableHead align="end">
                                            {t('inbox.customers.col_spent')}
                                        </TableHead>
                                        <TableHead align="center">
                                            {t('inbox.customers.col_success')}
                                        </TableHead>
                                        <TableHead>
                                            {t('inbox.customers.col_last')}
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {items.map((c) => (
                                        <TableRow
                                            key={c.id}
                                            className="cursor-pointer"
                                            onClick={() =>
                                                router.visit(show.url(c.id))
                                            }
                                        >
                                            <TableCell>
                                                <Link
                                                    href={show.url(c.id)}
                                                    className="flex items-center gap-3"
                                                    onClick={(e) =>
                                                        e.stopPropagation()
                                                    }
                                                >
                                                    <Avatar
                                                        name={c.name}
                                                        src={c.avatar_url}
                                                        size="md"
                                                    />
                                                    <span className="min-w-0">
                                                        <span className="block truncate text-label text-primary">
                                                            {c.name}
                                                        </span>
                                                        <span className="block font-mono-id text-caption text-secondary">
                                                            {c.phone ?? '—'}
                                                        </span>
                                                    </span>
                                                </Link>
                                            </TableCell>
                                            <TableCell>
                                                <span className="flex gap-1.5">
                                                    {(c.channels ?? []).map(
                                                        (ch) => (
                                                            <ChannelLogo
                                                                key={ch}
                                                                channel={channelKind(
                                                                    ch,
                                                                )}
                                                                size={16}
                                                            />
                                                        ),
                                                    )}
                                                </span>
                                            </TableCell>
                                            <TableCell>
                                                <span className="flex max-w-56 flex-wrap gap-1">
                                                    {(c.tags ?? [])
                                                        .slice(0, 3)
                                                        .map((tag) => (
                                                            <span
                                                                key={tag.id}
                                                                className="inline-flex h-5 items-center rounded-sm bg-brand-subtle px-1.5 text-label-sm text-brand-text"
                                                            >
                                                                {tag.name}
                                                            </span>
                                                        ))}
                                                </span>
                                            </TableCell>
                                            <TableCell
                                                align="end"
                                                className="tabular"
                                            >
                                                {formatNumber(
                                                    c.orders_count ?? 0,
                                                )}
                                            </TableCell>
                                            <TableCell
                                                align="end"
                                                className="tabular"
                                            >
                                                {formatBDT(
                                                    c.total_spent_minor ?? 0,
                                                )}
                                            </TableCell>
                                            <TableCell align="center">
                                                <SuccessPill
                                                    rate={
                                                        c.delivery_success_rate
                                                    }
                                                />
                                            </TableCell>
                                            <TableCell className="text-secondary">
                                                {c.last_seen_at
                                                    ? formatRelativeShort(
                                                          c.last_seen_at,
                                                      )
                                                    : '—'}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                    <div className="flex items-center justify-between text-caption text-secondary">
                        <span>
                            {t('inbox.customers.showing', {
                                count: formatNumber(items.length),
                            })}
                        </span>
                        {cursor ? (
                            <Button
                                variant="secondary"
                                size="sm"
                                loading={loadingMore}
                                onClick={() => {
                                    appending.current = true;
                                    setLoadingMore(true);
                                    router.reload({
                                        data: { cursor },
                                        only: ['contacts'],
                                        onFinish: () => setLoadingMore(false),
                                    });
                                }}
                            >
                                {t('inbox.customers.load_more')}
                            </Button>
                        ) : null}
                    </div>
                </div>
            </div>
        </>
    );
}

CustomersIndex.layout = () => ({
    breadcrumbs: [
        { label: translate('inbox.customers.title') },
        { label: translate('inbox.customers.all') },
    ],
    content: 'wide',
});
