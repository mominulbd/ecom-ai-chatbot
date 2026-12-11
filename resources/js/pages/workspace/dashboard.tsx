import { Deferred, Head, Link, router, usePage } from '@inertiajs/react';
import {
    BarChart3,
    Calendar,
    CircleDollarSign,
    Clock,
    MessageCircle,
    Play,
    ShoppingBag,
    Sparkles,
    Star,
    TrendingUp,
    UsersRound,
} from 'lucide-react';
import * as React from 'react';
import {
    Button,
    Card,
    EmptyState,
    ErrorState,
    KpiCard,
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
    Skeleton,
} from '@/components/ui';
import {
    AiHumanChart,
    Automations,
    ChannelHealth,
    ChannelPerformance,
    HandoffReasons,
    Insights,
    RecentOrders,
    signed,
    UsageCard,
    WaitingChats,
} from '@/components/workspace/dashboard/sections';
import {
    SetupAside,
    SetupChecklist,
} from '@/components/workspace/dashboard/setup';
import { PATHS } from '@/components/workspace/dashboard/types';
import type {
    CountKpi,
    DashboardRange,
    DashboardSetup,
    DashboardStats,
} from '@/components/workspace/dashboard/types';
import { t as translate, useLocale, useT } from '@/i18n';
import {
    formatBDT,
    formatDuration,
    formatNumber,
    formatPercent,
    localHour,
} from '@/lib/format';
import { dashboard } from '@/routes';
import type { SharedProps } from '@/types';

type Props = {
    range: DashboardRange;
    has_activity: boolean;
    setup: DashboardSetup;
    stats?: DashboardStats;
};

/**
 * Home dashboard — Figma 03 Dashboard: Default (Light 33:26751 / Dark 33:81442 / EN 75:102011 /
 * Mobile 33:81963), New workspace with setup checklist (33:97930), Loading (33:98575), Error (33:98841).
 * `setup` loads eagerly; `stats` is a deferred prop, so the skeleton shows while it loads.
 */
export default function Dashboard({
    range,
    has_activity,
    setup,
    stats,
}: Props) {
    const t = useT();
    const locale = useLocale();
    const { auth, workspace, usage } = usePage<SharedProps>().props;
    const firstName = (auth.user?.name ?? '').split(' ')[0];
    const setupIncomplete = setup.completed < setup.total;
    const showSetup = setupIncomplete && !has_activity;

    const hour = localHour();
    const greetingKey =
        hour < 12
            ? 'morning'
            : hour < 16
              ? 'afternoon'
              : hour < 20
                ? 'evening'
                : 'night';

    const periodLabel =
        range === 'today'
            ? t('workspace.dashboard.subtitle_today')
            : t('workspace.dashboard.subtitle_days', {
                  count: range === '30d' ? 30 : 7,
              });

    return (
        <>
            <Head title={t('workspace.dashboard.title')} />

            <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div className="flex min-w-0 flex-col gap-1">
                    <h1 className="text-h2 text-primary">
                        {showSetup
                            ? t('workspace.dashboard.setup.welcome', {
                                  name: firstName,
                              })
                            : t(`workspace.dashboard.greeting.${greetingKey}`, {
                                  name: firstName,
                              })}
                    </h1>
                    <p className="text-body text-secondary">
                        {showSetup
                            ? t('workspace.dashboard.setup.welcome_body', {
                                  count: setup.total - setup.completed,
                              })
                            : t('workspace.dashboard.subtitle', {
                                  period: periodLabel,
                                  workspace: workspace?.name ?? '',
                                  updated: t('workspace.dashboard.updated_now'),
                              })}
                    </p>
                </div>
                {showSetup ? null : (
                    <div className="flex shrink-0 items-center gap-3">
                        <Select
                            value={range}
                            onValueChange={(value: string) =>
                                router.get(
                                    dashboard.url({ query: { range: value } }),
                                    {},
                                    {
                                        preserveScroll: true,
                                        preserveState: true,
                                    },
                                )
                            }
                        >
                            <SelectTrigger
                                aria-label={t(
                                    'workspace.dashboard.range.label',
                                )}
                                leadingIcon={<Calendar className="size-4" />}
                                className="w-48"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {(['today', '7d', '30d'] as const).map((r) => (
                                    <SelectItem key={r} value={r}>
                                        {t(`workspace.dashboard.range.${r}`)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Button asChild variant="secondary">
                            <Link href={PATHS.analytics}>
                                <BarChart3 aria-hidden />
                                {t('workspace.dashboard.full_report')}
                            </Link>
                        </Button>
                    </div>
                )}
            </header>

            {showSetup ? (
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                    <SetupChecklist setup={setup} />
                    <SetupAside
                        plan={workspace?.plan ?? 'pilot'}
                        limit={usage?.limit ?? setup.ai_replies.limit}
                        used={usage?.used ?? setup.ai_replies.used}
                    />
                </div>
            ) : null}

            {showSetup ? (
                <NewWorkspaceStats />
            ) : (
                <Deferred
                    data="stats"
                    fallback={<DashboardSkeleton />}
                    rescue={<DashboardError />}
                >
                    {stats ? (
                        <Stats stats={stats} locale={locale} />
                    ) : (
                        <DashboardSkeleton />
                    )}
                </Deferred>
            )}
        </>
    );
}

Dashboard.layout = () => ({
    breadcrumbs: [
        {
            title: translate('workspace.dashboard.title'),
            href: dashboard.url(),
        },
    ],
});

/* ------------------------------------------------------------------ KPI helpers */

function trendOf(change: number | null | undefined): 'up' | 'down' | 'neutral' {
    if (change === null || change === undefined || change === 0) {
        return 'neutral';
    }

    return change > 0 ? 'up' : 'down';
}

function pctDelta(kpi: CountKpi, locale: 'bn' | 'en'): string | undefined {
    return kpi.change_pct === null
        ? undefined
        : `${signed(kpi.change_pct, locale)}%`;
}

function Stats({
    stats,
    locale,
}: {
    stats: DashboardStats;
    locale: 'bn' | 'en';
}) {
    const t = useT();
    const { usage } = usePage<SharedProps>().props;
    const k = stats.kpis;
    const days = stats.period.days;
    const vs = t('workspace.dashboard.kpi.vs_previous', { count: days });
    const points = (v: number | null) =>
        v === null
            ? undefined
            : t('workspace.dashboard.kpi.points', { value: signed(v, locale) });

    return (
        <>
            <Insights insights={stats.insights} />

            <section
                aria-label={t('workspace.dashboard.title')}
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
            >
                <KpiCard
                    label={t('workspace.dashboard.kpi.conversations')}
                    icon={<MessageCircle />}
                    value={formatNumber(k.conversations.value ?? 0, locale)}
                    delta={pctDelta(k.conversations, locale)}
                    trend={trendOf(k.conversations.change_pct)}
                    comparison={vs}
                />
                <KpiCard
                    label={t('workspace.dashboard.kpi.ai_handled')}
                    icon={<Sparkles />}
                    iconTone="ai"
                    value={formatPercent(k.ai_handled_pct.value, locale)}
                    delta={points(k.ai_handled_pct.change_pts)}
                    trend={trendOf(k.ai_handled_pct.change_pts)}
                    comparison={t('workspace.dashboard.kpi.ai_count', {
                        count: k.ai_handled_pct.ai_count,
                    })}
                />
                <KpiCard
                    label={t('workspace.dashboard.kpi.human_handled')}
                    icon={<UsersRound />}
                    value={formatNumber(k.human_handled.value ?? 0, locale)}
                    delta={pctDelta(k.human_handled, locale)}
                    trend={trendOf(k.human_handled.change_pct)}
                    lowerIsBetter
                    comparison={t('workspace.dashboard.kpi.human_note')}
                />
                <KpiCard
                    label={t('workspace.dashboard.kpi.first_response')}
                    icon={<Clock />}
                    value={
                        k.first_response_sec.value === null
                            ? '—'
                            : formatDuration(
                                  k.first_response_sec.value * 1000,
                                  locale,
                                  { withSeconds: true },
                              )
                    }
                    delta={
                        k.first_response_sec.value !== null &&
                        k.first_response_sec.previous !== null
                            ? `${k.first_response_sec.value - k.first_response_sec.previous > 0 ? '+' : '−'}${formatDuration(Math.abs(k.first_response_sec.value - k.first_response_sec.previous) * 1000, locale, { withSeconds: true })}`
                            : undefined
                    }
                    trend={trendOf(k.first_response_sec.change_pct)}
                    lowerIsBetter
                    comparison={vs}
                />
                <KpiCard
                    label={t('workspace.dashboard.kpi.orders')}
                    icon={<ShoppingBag />}
                    value={formatNumber(k.orders.value ?? 0, locale)}
                    delta={pctDelta(k.orders, locale)}
                    trend={trendOf(k.orders.change_pct)}
                    comparison={
                        k.orders.previous !== null
                            ? t('workspace.dashboard.kpi.vs_previous_value', {
                                  count: days,
                                  value: formatNumber(
                                      k.orders.previous,
                                      locale,
                                  ),
                              })
                            : vs
                    }
                />
                <KpiCard
                    label={t('workspace.dashboard.kpi.revenue')}
                    icon={<CircleDollarSign />}
                    value={formatBDT(k.revenue_minor.value ?? 0, locale)}
                    delta={pctDelta(k.revenue_minor, locale)}
                    trend={trendOf(k.revenue_minor.change_pct)}
                    comparison={t('workspace.dashboard.kpi.avg_order', {
                        amount: formatBDT(
                            k.revenue_minor.avg_order_minor,
                            locale,
                        ),
                    })}
                />
                <KpiCard
                    label={t('workspace.dashboard.kpi.lead_conversion')}
                    icon={<TrendingUp />}
                    value={formatPercent(k.lead_conversion_pct.value, locale)}
                    delta={points(k.lead_conversion_pct.change_pts)}
                    trend={trendOf(k.lead_conversion_pct.change_pts)}
                    comparison={t('workspace.dashboard.kpi.conversion_note', {
                        conversations: formatNumber(
                            k.lead_conversion_pct.conversations,
                            locale,
                        ),
                        orders: formatNumber(
                            k.lead_conversion_pct.orders,
                            locale,
                        ),
                    })}
                />
                <KpiCard
                    label={t('workspace.dashboard.kpi.csat')}
                    icon={<Star />}
                    value={
                        k.csat
                            ? `${formatNumber(k.csat.value, locale)} / ${formatNumber(5, locale)}`
                            : '—'
                    }
                    comparison={t('workspace.dashboard.kpi.csat_none')}
                />
            </section>

            <div className="flex flex-col gap-4 lg:flex-row">
                <AiHumanChart
                    trend={stats.trend}
                    summary={stats.trend_summary}
                />
                <UsageCard usage={stats.usage} shared={usage} />
            </div>
            <div className="flex flex-col gap-4 lg:flex-row">
                <ChannelPerformance channels={stats.channels} />
                <ChannelHealth health={stats.channel_health} />
            </div>
            <div className="flex flex-col gap-4 lg:flex-row">
                <Automations
                    automations={stats.automations}
                    periodLabel={t(`workspace.dashboard.range.${stats.range}`)}
                />
                <HandoffReasons handoffs={stats.handoff_reasons} />
            </div>
            <div className="flex flex-col gap-4 lg:flex-row">
                <WaitingChats waiting={stats.waiting} />
                <RecentOrders orders={stats.recent_orders} />
            </div>
        </>
    );
}

/** New workspace: dashed KPIs + empty trend card (Figma 33:97930, lower half). */
function NewWorkspaceStats() {
    const t = useT();
    const empty = t('workspace.dashboard.kpi.empty');
    const zero = formatNumber(0, useLocale());

    return (
        <>
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                    label={t('workspace.dashboard.kpi.conversations')}
                    icon={<MessageCircle />}
                    value="—"
                    delta={zero}
                    comparison={empty}
                />
                <KpiCard
                    label={t('workspace.dashboard.kpi.ai_handled')}
                    icon={<Sparkles />}
                    iconTone="ai"
                    value="—"
                    delta={zero}
                    comparison={empty}
                />
                <KpiCard
                    label={t('workspace.dashboard.kpi.orders')}
                    icon={<ShoppingBag />}
                    value="—"
                    delta={zero}
                    comparison={empty}
                />
                <KpiCard
                    label={t('workspace.dashboard.kpi.revenue')}
                    icon={<CircleDollarSign />}
                    value="—"
                    delta={zero}
                    comparison={empty}
                />
            </section>
            <Card elevation="xs">
                <div className="flex flex-col gap-0.5">
                    <h2 className="text-title text-primary">
                        {t('workspace.dashboard.trend.title')}
                    </h2>
                    <p className="text-caption text-secondary">
                        {t('workspace.dashboard.trend.empty_description')}
                    </p>
                </div>
                <EmptyState
                    className="py-12"
                    icon={<MessageCircle />}
                    title={t('workspace.dashboard.trend.empty_title')}
                    description={t('workspace.dashboard.trend.empty_body')}
                    actions={
                        <>
                            <Button asChild variant="secondary">
                                <Link href={PATHS.tutorials}>
                                    <Play aria-hidden />
                                    {t('workspace.dashboard.trend.watch_video')}
                                </Link>
                            </Button>
                            <Button asChild>
                                <Link href="/ai/test-lab">
                                    {t('workspace.dashboard.trend.send_test')}
                                </Link>
                            </Button>
                        </>
                    }
                />
            </Card>
        </>
    );
}

/** Loading skeleton — Figma 33:98575. */
function DashboardSkeleton() {
    const t = useT();

    return (
        <div
            role="status"
            aria-busy="true"
            aria-label={t('workspace.dashboard.loading')}
            className="flex flex-col gap-6"
        >
            <div className="grid gap-4 md:grid-cols-3">
                {[0, 1, 2].map((i) => (
                    <Skeleton
                        key={i}
                        shape="block"
                        className="h-[150px] rounded-lg"
                    />
                ))}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 8 }, (_, i) => (
                    <KpiCard
                        key={i}
                        label={<Skeleton className="h-4 w-24" />}
                        value=""
                        loading
                    />
                ))}
            </div>
            <div className="flex flex-col gap-4 lg:flex-row">
                <Skeleton
                    shape="block"
                    className="h-[518px] flex-1 rounded-lg"
                />
                <Skeleton
                    shape="block"
                    className="h-[518px] w-full rounded-lg lg:w-[368px]"
                />
            </div>
        </div>
    );
}

/** Error state — Figma 33:98841. */
function DashboardError() {
    const t = useT();
    const [retrying, setRetrying] = React.useState(false);

    return (
        <Card elevation="xs" className="py-12">
            <ErrorState
                title={t('workspace.dashboard.error.title')}
                description={t('workspace.dashboard.error.description')}
                retryLabel={t('workspace.dashboard.error.retry')}
                retrying={retrying}
                onRetry={() => {
                    setRetrying(true);
                    router.reload({
                        only: ['stats'],
                        onFinish: () => setRetrying(false),
                    });
                }}
            />
        </Card>
    );
}
