import { Link } from '@inertiajs/react';
import {
    ArrowRight,
    Clock,
    Image as ImageIcon,
    Megaphone,
    MessageCircle,
    PackageX,
    ShoppingBag,
    Sparkles,
    Star,
    TrendingUp,
    UsersRound,
    Wallet,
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
import { localizeDigits } from '@/lib/format';
import {
    C,
    ChartCard,
    CsvButton,
    Heatmap,
    LegendItem,
    LineTrend,
    MeterRow,
    MiniBar,
    ShareBar,
    Sparkline,
    axisNumber,
} from '../charts';
import { useAnalytics, useCsvHref } from '../context';
import {
    channelColor,
    channelLabel,
    channelMark,
    fmtCount,
    fmtMoney,
    fmtPct,
    fmtSeconds,
    hourSlot,
    shortDay,
    weekdayName,
} from '../format';
import { KpiGrid } from '../kpis';
import type { Heatmap as HeatmapData, Insight, OverviewData } from '../types';

export const WEEK = [6, 7, 1, 2, 3, 4, 5];

export function Overview({ data }: { data: OverviewData }) {
    const t = useT();
    const locale = useLocale();
    const { filters } = useAnalytics();
    const k = data.kpis;
    const n = (v: unknown) =>
        fmtCount(typeof v === 'number' ? v : null, locale);

    return (
        <div className="flex flex-col gap-4">
            <KpiGrid
                items={[
                    {
                        kpi: k.conversations,
                        label: t('analytics.kpi.conversations'),
                        icon: <MessageCircle />,
                        comparison:
                            k.conversations.previous !== null
                                ? t('analytics.kpi.conversations_cmp', {
                                      count: n(k.conversations.previous),
                                      days: filters.days,
                                  })
                                : undefined,
                    },
                    {
                        kpi: k.ai_resolution,
                        label: t('analytics.kpi.ai_resolution'),
                        icon: <Sparkles />,
                        tone: 'ai',
                        comparison: t('analytics.kpi.ai_resolution_cmp', {
                            count: n(k.ai_resolution.meta.ai_resolved),
                        }),
                    },
                    {
                        kpi: k.chat_orders,
                        label: t('analytics.kpi.chat_orders'),
                        icon: <ShoppingBag />,
                        comparison: t('analytics.kpi.chat_orders_cmp', {
                            pct: fmtPct(
                                k.chat_orders.meta.lead_conversion as
                                    | number
                                    | null,
                                locale,
                            ),
                        }),
                    },
                    {
                        kpi: k.chat_revenue,
                        label: t('analytics.kpi.chat_revenue'),
                        icon: <Wallet />,
                        comparison: t('analytics.kpi.chat_revenue_cmp', {
                            aov: fmtMoney(
                                k.chat_revenue.meta.aov_minor as number | null,
                                locale,
                            ),
                        }),
                    },
                    {
                        kpi: k.first_response,
                        label: t('analytics.kpi.first_response'),
                        icon: <Clock />,
                        comparison: t('analytics.kpi.first_response_cmp', {
                            human: fmtSeconds(
                                k.first_response.meta.human as number | null,
                                locale,
                            ),
                            ai: fmtSeconds(
                                k.first_response.meta.ai as number | null,
                                locale,
                            ),
                        }),
                    },
                    {
                        kpi: k.human_handled,
                        label: t('analytics.kpi.human_handled'),
                        icon: <UsersRound />,
                        comparison: t('analytics.kpi.human_handled_cmp', {
                            pct: fmtPct(
                                k.human_handled.meta.handoff_rate as
                                    | number
                                    | null,
                                locale,
                            ),
                        }),
                    },
                    {
                        kpi: k.csat,
                        label: t('analytics.kpi.csat'),
                        icon: <Star />,
                        comparison: t('analytics.kpi.csat_cmp', {
                            count: n(k.csat.meta.ratings),
                            pct: fmtPct(
                                k.csat.meta.dislike_rate as number | null,
                                locale,
                            ),
                        }),
                    },
                    {
                        kpi: k.cancel_return,
                        label: t('analytics.kpi.cancel_return'),
                        icon: <PackageX />,
                        comparison: t('analytics.kpi.cancel_return_cmp', {
                            count: n(k.cancel_return.meta.count),
                        }),
                    },
                ]}
            />

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard
                    className="xl:col-span-2"
                    title={t('analytics.overview.daily_title')}
                    description={t('analytics.overview.daily_subtitle', {
                        days: filters.days,
                        channels: filters.channels.length
                            ? filters.channels
                                  .map((c) => channelLabel(c))
                                  .join(', ')
                            : t('analytics.filters.all_channels'),
                    })}
                    legend={
                        <>
                            <LegendItem
                                color={C.primary}
                                label={t('analytics.legend.current')}
                            />
                            {filters.compare ? (
                                <LegendItem
                                    color={C.previous}
                                    dashed
                                    label={t('analytics.legend.previous', {
                                        days: filters.days,
                                    })}
                                />
                            ) : null}
                        </>
                    }
                >
                    <LineTrend
                        data={data.daily}
                        xKey="date"
                        xFormat={(d) => shortDay(d, locale)}
                        yFormat={(v) => axisNumber(v, locale)}
                        tooltipTitle={(r) => shortDay(r.date, locale, true)}
                        series={[
                            {
                                key: 'current',
                                label: t('analytics.legend.current'),
                                color: C.primary,
                            },
                            ...(filters.compare
                                ? [
                                      {
                                          key: 'previous',
                                          label: t(
                                              'analytics.legend.previous',
                                              { days: filters.days },
                                          ),
                                          color: C.previous,
                                          dashed: true,
                                      },
                                  ]
                                : []),
                        ]}
                    />
                    {data.annotation ? (
                        <p className="flex items-center gap-2 rounded-md bg-subtle px-3 py-2 text-body-sm text-secondary">
                            <Megaphone
                                className="size-3.5 shrink-0"
                                aria-hidden
                            />
                            {t('analytics.overview.annotation', {
                                date: shortDay(data.annotation.date, locale),
                                pct: fmtPct(data.annotation.pct, locale),
                            })}
                        </p>
                    ) : null}
                </ChartCard>

                <ChannelMix rows={data.channel_mix} />
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard
                    className="xl:col-span-2"
                    title={t('analytics.overview.heatmap_title')}
                    description={t('analytics.overview.heatmap_subtitle')}
                >
                    <Heatmap data={data.heatmap} weekdays={WEEK} />
                    <PeakChips heatmap={data.heatmap} />
                </ChartCard>

                <ChartCard
                    title={t('analytics.overview.funnel_title')}
                    description={t('analytics.overview.funnel_subtitle', {
                        days: filters.days,
                    })}
                >
                    <div className="flex flex-col gap-4">
                        <MeterRow
                            label={t('analytics.overview.funnel_comments')}
                            value={fmtCount(data.funnel.comments, locale)}
                            share={data.funnel.comments ? 100 : 0}
                        />
                        <MeterRow
                            label={t('analytics.overview.funnel_dms')}
                            value={fmtCount(data.funnel.dms, locale)}
                            sub={pctOf(
                                data.funnel.dms,
                                data.funnel.comments,
                                locale,
                            )}
                            share={ratio(data.funnel.dms, data.funnel.comments)}
                        />
                        <MeterRow
                            label={t('analytics.overview.funnel_replies')}
                            value={fmtCount(data.funnel.replies, locale)}
                            sub={pctOf(
                                data.funnel.replies,
                                data.funnel.dms,
                                locale,
                            )}
                            share={ratio(
                                data.funnel.replies,
                                data.funnel.comments,
                            )}
                        />
                        <MeterRow
                            label={t('analytics.overview.funnel_orders')}
                            value={fmtCount(data.funnel.orders, locale)}
                            sub={pctOf(
                                data.funnel.orders,
                                data.funnel.replies,
                                locale,
                            )}
                            share={ratio(
                                data.funnel.orders,
                                data.funnel.comments,
                            )}
                        />
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-success-subtle px-3 py-2.5">
                        <span className="text-body-sm text-success-text">
                            {t('analytics.overview.funnel_revenue')}
                        </span>
                        <span className="text-label-lg text-success-text tabular">
                            {fmtMoney(data.funnel.revenue_minor, locale)}
                        </span>
                    </div>
                    {data.links.sales ? (
                        <Link
                            href={data.links.sales}
                            className="inline-flex items-center gap-1 self-start px-3 text-label text-primary hover:underline"
                        >
                            {t('analytics.overview.full_attribution')}
                            <ArrowRight className="size-3.5" aria-hidden />
                        </Link>
                    ) : null}
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <TopProducts data={data} />
                <Insights items={data.insights} />
            </div>
        </div>
    );
}

function ratio(a: number, b: number): number | null {
    return b > 0 ? (a / b) * 100 : null;
}

function pctOf(a: number, b: number, locale: 'bn' | 'en'): string | undefined {
    return b > 0 ? fmtPct(Math.round((a / b) * 1000) / 10, locale) : undefined;
}

export function ChannelMix({ rows }: { rows: OverviewData['channel_mix'] }) {
    const t = useT();
    const locale = useLocale();

    return (
        <ChartCard
            title={t('analytics.overview.mix_title')}
            description={t('analytics.overview.mix_subtitle')}
        >
            <ShareBar
                label={t('analytics.overview.mix_title')}
                parts={rows.map((r) => ({
                    key: r.channel,
                    value: r.value,
                    color: channelColor(r.channel),
                    title: `${channelLabel(r.channel)} · ${fmtPct(r.share, locale)}`,
                }))}
            />
            <ul className="flex flex-col">
                {rows.map((r) => (
                    <li
                        key={r.channel}
                        className="flex items-center gap-3 border-b border-subtle py-3 last:border-b-0"
                    >
                        <span
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ background: channelColor(r.channel) }}
                            aria-hidden
                        />
                        <ChannelLogo
                            channel={channelMark(r.channel)}
                            size={18}
                        />
                        <span className="min-w-0 flex-1 truncate text-body text-primary">
                            {channelLabel(r.channel, true)}
                        </span>
                        <span className="text-label-lg text-primary tabular">
                            {fmtCount(r.value, locale)}
                        </span>
                        <span className="w-12 text-end text-caption text-tertiary tabular">
                            {fmtPct(r.share, locale)}
                        </span>
                    </li>
                ))}
            </ul>
        </ChartCard>
    );
}

function PeakChips({ heatmap }: { heatmap: HeatmapData }) {
    const t = useT();
    const locale = useLocale();
    const avg = (v: number) => localizeDigits(String(Math.round(v)), locale);
    const chips = [
        heatmap.busiest
            ? {
                  icon: <TrendingUp />,
                  label: t('analytics.overview.peak_busiest'),
                  value: `${weekdayName(heatmap.busiest.weekday)}, ${hourSlot(heatmap.busiest.hour, locale)}`,
              }
            : null,
        heatmap.lunch && heatmap.lunch.avg > 0
            ? {
                  icon: <Clock />,
                  label: t('analytics.overview.peak_lunch'),
                  value: t('analytics.overview.peak_lunch_value', {
                      hour: hourSlot(heatmap.lunch.hour, locale),
                      count: avg(heatmap.lunch.avg),
                  }),
              }
            : null,
        heatmap.evening && heatmap.evening.avg > 0
            ? {
                  icon: <UsersRound />,
                  label: t('analytics.overview.peak_tip'),
                  value: t('analytics.overview.peak_tip_value', {
                      hour: hourSlot(heatmap.evening.hour - 1, locale, 2),
                  }),
              }
            : null,
    ].filter((c) => c !== null);

    if (!chips.length) {
        return null;
    }

    return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {chips.map((c) => (
                <div
                    key={c.label}
                    className="flex flex-col gap-1 rounded-md bg-subtle px-3 py-2.5"
                >
                    <span className="flex items-center gap-1.5 text-caption text-secondary [&_svg]:size-3.5">
                        {c.icon}
                        {c.label}
                    </span>
                    <span className="text-label text-primary">{c.value}</span>
                </div>
            ))}
        </div>
    );
}

function TopProducts({ data }: { data: OverviewData }) {
    const t = useT();
    const locale = useLocale();
    const { filters, canExport } = useAnalytics();
    const csv = useCsvHref('top_products');

    return (
        <ChartCard
            className="xl:col-span-2"
            title={t('analytics.overview.products_title')}
            description={t('analytics.overview.products_subtitle')}
            action={
                <div className="flex items-center gap-1">
                    <CsvButton href={csv} disabled={!canExport} />
                    {data.links.products ? (
                        <Link
                            href={data.links.products}
                            className="inline-flex items-center gap-1 px-2 text-label text-primary hover:underline"
                        >
                            {t('analytics.overview.all_products')}
                            <ArrowRight className="size-3.5" aria-hidden />
                        </Link>
                    ) : null}
                </div>
            }
        >
            {data.top_products.length === 0 ? (
                <p className="rounded-md bg-subtle px-4 py-8 text-center text-body-sm text-secondary">
                    {t('analytics.overview.no_products')}
                </p>
            ) : (
                <TableContainer className="border-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {t('analytics.overview.col_product')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.overview.col_orders')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.overview.col_revenue')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.overview.col_conversion')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.overview.col_trend', {
                                        days: filters.days,
                                    })}
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data.top_products.map((p) => (
                                <TableRow key={p.product_id}>
                                    <TableCell>
                                        <div className="flex items-center gap-3">
                                            {p.image_url ? (
                                                <img
                                                    src={p.image_url}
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
                                                <span className="truncate text-label-lg text-primary">
                                                    {p.name}
                                                </span>
                                                <span className="truncate text-caption text-tertiary">
                                                    {p.sku
                                                        ? t(
                                                              'analytics.overview.sku_stock',
                                                              {
                                                                  sku: p.sku,
                                                                  stock: fmtCount(
                                                                      p.stock,
                                                                      locale,
                                                                  ),
                                                              },
                                                          )
                                                        : t(
                                                              'analytics.overview.stock',
                                                              {
                                                                  stock: fmtCount(
                                                                      p.stock,
                                                                      locale,
                                                                  ),
                                                              },
                                                          )}
                                                </span>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {fmtCount(p.orders, locale)}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {fmtMoney(p.revenue_minor, locale)}
                                    </TableCell>
                                    <TableCell align="end">
                                        <span className="inline-flex items-center gap-2 tabular">
                                            <MiniBar value={p.conversion} />
                                            {fmtPct(p.conversion, locale)}
                                        </span>
                                    </TableCell>
                                    <TableCell align="end">
                                        <span className="inline-flex justify-end">
                                            <Sparkline
                                                values={p.sparkline}
                                                trend={p.trend}
                                            />
                                        </span>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
        </ChartCard>
    );
}

/** Insight text from a `{key, params}` hint (server sends raw numbers; the UI formats them). */
export function insightParams(
    i: Insight,
    locale: 'bn' | 'en',
): Record<string, string | number> {
    const p = { ...i.params };

    if (
        i.key === 'busiest' &&
        typeof p.weekday === 'number' &&
        typeof p.hour === 'number'
    ) {
        return { day: weekdayName(p.weekday), hour: hourSlot(p.hour, locale) };
    }

    if (typeof p.rate === 'number') {
        p.rate = localizeDigits(String(p.rate), locale);
    }

    return p;
}

export function InsightCard({ base, item }: { base: string; item: Insight }) {
    const t = useT();
    const locale = useLocale();
    const params = insightParams(item, locale);

    return (
        <div className="flex gap-3 rounded-lg border border-subtle bg-accent-subtle p-4">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface text-accent-text">
                <Sparkles className="size-4" aria-hidden />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
                <p className="text-label-lg text-primary">
                    {t(`${base}.${item.key}.title`, params)}
                </p>
                <p className="text-body-sm text-secondary">
                    {t(`${base}.${item.key}.body`, params)}
                </p>
                {item.href ? (
                    <Link
                        href={item.href}
                        className="mt-1 inline-flex items-center gap-1 self-start text-label text-brand-text hover:underline"
                    >
                        {t(`${base}.${item.key}.action`)}
                        <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                ) : null}
            </div>
        </div>
    );
}

function Insights({ items }: { items: Insight[] }) {
    const t = useT();

    return (
        <section
            className="flex flex-col gap-3"
            aria-labelledby="analytics-insights"
        >
            <h3
                id="analytics-insights"
                className="flex items-center gap-2 text-title text-primary"
            >
                <Sparkles className="size-4 text-accent-text" aria-hidden />
                {t('analytics.overview.insights_title')}
            </h3>
            {items.length ? (
                items.map((i) => (
                    <InsightCard
                        key={i.key}
                        base="analytics.insights"
                        item={i}
                    />
                ))
            ) : (
                <p className="rounded-lg border border-dashed border-default px-4 py-6 text-center text-body-sm text-secondary">
                    {t('analytics.insights.empty')}
                </p>
            )}
        </section>
    );
}
