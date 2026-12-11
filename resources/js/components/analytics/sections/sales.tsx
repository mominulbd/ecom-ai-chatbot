import {
    Banknote,
    Image as ImageIcon,
    Info,
    Megaphone,
    MessageCircle,
    ShoppingBag,
    Tag,
    TrendingUp,
    Wallet,
    Zap,
} from 'lucide-react';
import {
    ChannelLogo,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { formatDate } from '@/lib/format';
import { C, ChartCard, CsvButton, MeterRow } from '../charts';
import { useAnalytics, useCsvHref } from '../context';
import {
    channelColor,
    channelLabel,
    channelMark,
    fmtCount,
    fmtMoney,
    fmtPct,
} from '../format';
import { KpiGrid } from '../kpis';
import type { SalesData } from '../types';

const STATUS_COLOR: Record<string, string> = {
    confirmed: C.human,
    packed: C.human,
    shipped: C.primary,
    delivered: C.success,
    cancelled: C.previous,
    returned: C.danger,
};

export function Sales({ data }: { data: SalesData }) {
    const t = useT();
    const locale = useLocale();
    const { filters, canExport } = useAnalytics();
    const salesCsv = useCsvHref('sales');
    const postsCsv = useCsvHref('top_posts');
    const statusCsv = useCsvHref('orders_by_status');
    const k = data.kpis;
    const f = data.funnel;
    const pctOf = (a: number, b: number) =>
        b > 0 ? fmtPct(Math.round((a / b) * 1000) / 10, locale) : '—';
    const base = Math.max(f.comments, 1);

    const steps = [
        {
            key: 'posts',
            icon: <Megaphone />,
            value: fmtCount(f.posts, locale),
            sub: null,
            height: 100,
            color: 'var(--bg-muted)',
        },
        {
            key: 'comments',
            icon: <MessageCircle />,
            value: fmtCount(f.comments, locale),
            sub: null,
            height: f.comments ? 100 : 0,
            color: C.primary,
        },
        {
            key: 'dms',
            icon: <Zap />,
            value: fmtCount(f.dms, locale),
            sub: t('analytics.sales.step_of_comments', {
                pct: pctOf(f.dms, f.comments),
            }),
            height: (f.dms / base) * 100,
            color: C.primary,
        },
        {
            key: 'replies',
            icon: <MessageCircle />,
            value: fmtCount(f.replies, locale),
            sub: t('analytics.sales.step_of_dms', {
                pct: pctOf(f.replies, f.dms),
            }),
            height: (f.replies / base) * 100,
            color: C.primary,
        },
        {
            key: 'orders',
            icon: <ShoppingBag />,
            value: fmtCount(f.orders, locale),
            sub: t('analytics.sales.step_of_replies', {
                pct: pctOf(f.orders, f.replies),
            }),
            height: (f.orders / base) * 100,
            color: C.primary,
        },
        {
            key: 'revenue',
            icon: <Wallet />,
            value: fmtMoney(f.revenue_minor, locale),
            sub: f.aov_minor
                ? t('analytics.sales.step_aov', {
                      aov: fmtMoney(f.aov_minor, locale),
                  })
                : null,
            height: (f.orders / base) * 100,
            color: C.success,
        },
    ];

    return (
        <div className="flex flex-col gap-4">
            <KpiGrid
                items={[
                    {
                        kpi: k.revenue,
                        label: t('analytics.kpi.revenue'),
                        icon: <Wallet />,
                        comparison: t('analytics.kpi.revenue_cmp', {
                            pct: fmtPct(
                                k.revenue.meta.store_share as number | null,
                                locale,
                            ),
                        }),
                    },
                    {
                        kpi: k.orders,
                        label: t('analytics.kpi.orders'),
                        icon: <ShoppingBag />,
                        comparison: t('analytics.kpi.orders_cmp', {
                            count: fmtCount(
                                k.orders.meta.by_ai as number,
                                locale,
                            ),
                        }),
                    },
                    {
                        kpi: k.aov,
                        label: t('analytics.kpi.aov'),
                        icon: <Tag />,
                        comparison:
                            k.aov.previous !== null
                                ? t('analytics.kpi.aov_cmp', {
                                      value: fmtMoney(k.aov.previous, locale),
                                      days: filters.days,
                                  })
                                : undefined,
                    },
                    {
                        kpi: k.lead_conversion,
                        label: t('analytics.kpi.lead_conversion'),
                        icon: <TrendingUp />,
                        comparison: t('analytics.kpi.lead_conversion_cmp'),
                    },
                ]}
            />

            <ChartCard
                title={t('analytics.sales.funnel_title')}
                description={t('analytics.sales.funnel_subtitle')}
                action={
                    <CsvButton
                        href={salesCsv}
                        disabled={!canExport}
                        label={t('analytics.csv_download')}
                    />
                }
            >
                <div className="grid grid-cols-3 gap-x-2 gap-y-4 md:grid-cols-6">
                    {steps.map((s) => (
                        <div
                            key={s.key}
                            className="flex min-w-0 flex-col gap-1"
                        >
                            <span className="flex items-center gap-1.5 text-caption text-secondary [&_svg]:size-3.5">
                                {s.icon}
                                {t(`analytics.sales.steps.${s.key}`)}
                            </span>
                            <span
                                className={
                                    s.key === 'revenue'
                                        ? 'text-h4 text-success-text tabular'
                                        : 'text-h4 text-primary tabular'
                                }
                            >
                                {s.value}
                            </span>
                            <span className="h-5 text-caption text-tertiary">
                                {s.sub}
                            </span>
                        </div>
                    ))}
                </div>
                <div
                    className="hidden h-36 items-end gap-2 md:grid md:grid-cols-6"
                    aria-hidden
                >
                    {steps.map((s) => (
                        <div
                            key={s.key}
                            className="rounded-t-sm"
                            style={{
                                height: `${Math.max(s.height > 0 ? 3 : 0, Math.min(100, s.height))}%`,
                                background: s.color,
                            }}
                        />
                    ))}
                </div>
                <p className="flex gap-2 rounded-md bg-subtle px-3 py-2.5 text-body-sm text-secondary">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {t('analytics.sales.attribution_note')}
                </p>
            </ChartCard>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard
                    className="xl:col-span-2"
                    title={t('analytics.sales.posts_title')}
                    description={t('analytics.sales.posts_subtitle')}
                    action={<CsvButton href={postsCsv} disabled={!canExport} />}
                >
                    {data.top_posts.length === 0 ? (
                        <p className="rounded-md bg-subtle px-4 py-8 text-center text-body-sm text-secondary">
                            {t('analytics.sales.no_posts')}
                        </p>
                    ) : (
                        <TableContainer className="border-0">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>
                                            {t('analytics.sales.col_post')}
                                        </TableHead>
                                        <TableHead align="end">
                                            {t('analytics.sales.col_comments')}
                                        </TableHead>
                                        <TableHead align="end">
                                            {t('analytics.sales.col_dm')}
                                        </TableHead>
                                        <TableHead align="end">
                                            {t('analytics.sales.col_orders')}
                                        </TableHead>
                                        <TableHead align="end">
                                            {t('analytics.sales.col_revenue')}
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {data.top_posts.map((p) => (
                                        <TableRow key={p.post_id}>
                                            <TableCell className="max-w-[300px]">
                                                <div className="flex items-center gap-3">
                                                    {p.thumbnail_url ? (
                                                        <img
                                                            src={
                                                                p.thumbnail_url
                                                            }
                                                            alt=""
                                                            className="size-10 shrink-0 rounded-md object-cover"
                                                        />
                                                    ) : (
                                                        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-brand-subtle text-brand-text">
                                                            <ImageIcon
                                                                className="size-4"
                                                                aria-hidden
                                                            />
                                                        </span>
                                                    )}
                                                    <div className="flex min-w-0 flex-col">
                                                        {p.permalink ? (
                                                            <a
                                                                href={
                                                                    p.permalink
                                                                }
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="truncate text-label-lg text-primary hover:underline"
                                                            >
                                                                {p.preview ??
                                                                    t(
                                                                        'analytics.sales.untitled_post',
                                                                        {
                                                                            id: p.post_id.slice(
                                                                                -6,
                                                                            ),
                                                                        },
                                                                    )}
                                                            </a>
                                                        ) : (
                                                            <span className="truncate text-label-lg text-primary">
                                                                {p.preview ??
                                                                    t(
                                                                        'analytics.sales.untitled_post',
                                                                        {
                                                                            id: p.post_id.slice(
                                                                                -6,
                                                                            ),
                                                                        },
                                                                    )}
                                                            </span>
                                                        )}
                                                        <span className="flex items-center gap-1 text-caption text-tertiary">
                                                            <ChannelLogo
                                                                channel={channelMark(
                                                                    p.channel,
                                                                )}
                                                                size={14}
                                                            />
                                                            {formatDate(
                                                                p.first_at,
                                                                locale,
                                                            )}
                                                        </span>
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell
                                                align="end"
                                                className="tabular"
                                            >
                                                {fmtCount(p.comments, locale)}
                                            </TableCell>
                                            <TableCell
                                                align="end"
                                                className="tabular"
                                            >
                                                {fmtCount(p.dms, locale)}
                                            </TableCell>
                                            <TableCell
                                                align="end"
                                                className="tabular"
                                            >
                                                {fmtCount(p.orders, locale)}
                                            </TableCell>
                                            <TableCell
                                                align="end"
                                                className="text-success-text tabular"
                                            >
                                                {fmtMoney(
                                                    p.revenue_minor,
                                                    locale,
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                </ChartCard>

                <ChartCard
                    title={t('analytics.sales.by_channel_title')}
                    description={t('analytics.sales.by_channel_subtitle')}
                >
                    <div className="flex flex-col gap-4">
                        {data.revenue_by_channel.map((r) => (
                            <MeterRow
                                key={r.channel}
                                logo={
                                    <ChannelLogo
                                        channel={channelMark(r.channel)}
                                        size={16}
                                    />
                                }
                                label={channelLabel(r.channel)}
                                value={fmtMoney(r.revenue_minor, locale)}
                                share={r.share}
                                color={channelColor(r.channel)}
                            />
                        ))}
                    </div>
                    {data.revenue_by_channel.some(
                        (r) => r.channel === 'tiktok',
                    ) ? (
                        <p className="flex gap-2 rounded-md bg-info-subtle px-3 py-2.5 text-body-sm text-info-text">
                            <Info
                                className="mt-0.5 size-4 shrink-0"
                                aria-hidden
                            />
                            {t('analytics.sales.tiktok_note')}
                        </p>
                    ) : null}
                </ChartCard>
            </div>

            <ChartCard
                title={t('analytics.sales.status_title')}
                description={t('analytics.sales.status_subtitle', {
                    count: fmtCount(data.orders_by_status.total, locale),
                })}
                action={<CsvButton href={statusCsv} disabled={!canExport} />}
            >
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-2">
                        {data.orders_by_status.rows.map((r) => (
                            <MeterRow
                                key={r.status}
                                label={t(
                                    `analytics.sales.statuses.${r.status}`,
                                )}
                                value={fmtCount(r.count, locale)}
                                sub={pctOf(
                                    r.count,
                                    data.orders_by_status.total,
                                )}
                                share={
                                    data.orders_by_status.total
                                        ? (r.count /
                                              data.orders_by_status.total) *
                                          100
                                        : 0
                                }
                                color={STATUS_COLOR[r.status]}
                            />
                        ))}
                    </div>
                    <div className="flex flex-col gap-1 rounded-md bg-success-subtle p-4">
                        <span className="flex items-center gap-1.5 text-caption text-success-text">
                            <Banknote className="size-3.5" aria-hidden />
                            {t('analytics.sales.cod_success')}
                        </span>
                        <span className="text-h3 text-success-text tabular">
                            {fmtPct(data.orders_by_status.cod_success, locale)}
                        </span>
                        <span className="text-caption text-success-text">
                            {t('analytics.sales.cod_detail', {
                                delivered: fmtCount(
                                    data.orders_by_status.cod_delivered,
                                    locale,
                                ),
                                returned: fmtCount(
                                    data.orders_by_status.cod_returned,
                                    locale,
                                ),
                            })}
                        </span>
                    </div>
                </div>
            </ChartCard>
        </div>
    );
}
