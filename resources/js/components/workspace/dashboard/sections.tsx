import { Link } from '@inertiajs/react';
import {
    ArrowRight,
    CalendarDays,
    Clock,
    ImageIcon,
    Info,
    MessageCircle,
    Sparkles,
    Users,
} from 'lucide-react';
import * as React from 'react';
import {
    Avatar,
    Badge,
    Button,
    Card,
    ChannelLogo,
    EmptyState,
    OrderStatusChip,
    Switch,
} from '@/components/ui';
import type { OrderStatus } from '@/components/ui/status-pill';
import { hasTranslation, useLocale, useT } from '@/i18n';
import {
    formatBDT,
    formatDate,
    formatDuration,
    formatNumber,
    formatPercent,
    formatRelative,
    localizeDigits,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { PATHS } from './types';
import type { ChannelType, DashboardStats } from './types';

/* ------------------------------------------------------------------ shared */

/** Card header with a 16px Title + Caption subtitle and an optional right action (Figma card headers). */
export function SectionCard({
    title,
    description,
    action,
    className,
    children,
}: {
    title: React.ReactNode;
    description?: React.ReactNode;
    action?: React.ReactNode;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <Card elevation="xs" className={cn('min-w-0', className)}>
            <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 flex-col gap-0.5">
                    <h2 className="text-title text-primary">{title}</h2>
                    {description ? (
                        <p className="text-caption text-secondary">
                            {description}
                        </p>
                    ) : null}
                </div>
                {action}
            </div>
            {children}
        </Card>
    );
}

export function ArrowLink({
    href,
    children,
}: {
    href: string;
    children: React.ReactNode;
}) {
    return (
        <Link
            href={href}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-3 text-label text-primary outline-none hover:bg-hover focus-visible:shadow-focus"
        >
            {children}
            <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
        </Link>
    );
}

export function channelName(
    t: (k: string) => string,
    type: ChannelType,
    fallback?: string,
): string {
    const key = `workspace.dashboard.channels.names.${type}`;
    const label = t(key);

    return label === key ? (fallback ?? type) : label;
}

export function reasonLabel(
    t: (k: string) => string,
    reason: string | null,
): string {
    // Hand-off reasons are the AI domain's codes (ai.handoff.reasons.*), shared by inbox, analytics and here.
    const code = reason || 'other';

    if (hasTranslation(`ai.handoff.reasons.${code}`)) {
        return t(`ai.handoff.reasons.${code}`);
    }

    if (hasTranslation(`workspace.dashboard.handoff.reasons.${code}`)) {
        return t(`workspace.dashboard.handoff.reasons.${code}`);
    }

    return code;
}

function seconds(value: number | null, locale: 'bn' | 'en'): string {
    return value === null
        ? '—'
        : formatDuration(value * 1000, locale, { withSeconds: true });
}

/* ------------------------------------------------------------------ insights */

export function Insights({
    insights,
}: {
    insights: DashboardStats['insights'];
}) {
    const t = useT();
    const locale = useLocale();

    if (insights.length === 0) {
        return null;
    }

    return (
        <section
            className="flex flex-col gap-3"
            aria-labelledby="insights-title"
        >
            <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-accent" aria-hidden />
                <h2 id="insights-title" className="text-title text-primary">
                    {t('workspace.dashboard.insights.title')}
                </h2>
                <Badge tone="ai" size="sm">
                    {t('workspace.dashboard.insights.badge')}
                </Badge>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
                {insights.map((insight) => {
                    const params: Record<string, string | number> = {
                        ...insight.params,
                    };

                    if (typeof params.amount_minor === 'number') {
                        params.amount = formatBDT(params.amount_minor, locale);
                    }

                    if (insight.key === 'handoff_reason') {
                        params.reason = reasonLabel(t, String(params.reason));
                    }

                    if (insight.key === 'top_channel') {
                        params.channel = channelName(t, String(params.channel));
                    }

                    if (typeof params.pct === 'number') {
                        params.pct = localizeDigits(
                            String(Math.round(params.pct)),
                            locale,
                        );
                    }

                    const base = `workspace.dashboard.insights.${insight.key}`;

                    return (
                        <article
                            key={insight.key}
                            className="flex items-start gap-3 rounded-lg border border-subtle bg-accent-subtle p-4 shadow-xs"
                        >
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface text-accent">
                                <Sparkles className="size-4" aria-hidden />
                            </span>
                            <div className="flex min-w-0 flex-1 flex-col gap-1">
                                <p className="text-label-lg text-primary">
                                    {t(`${base}.title`, params)}
                                </p>
                                <p className="text-body-sm text-secondary">
                                    {t(`${base}.description`, params)}
                                </p>
                                <Link
                                    href={insight.href}
                                    className="inline-flex items-center gap-1 self-start rounded-xs text-label text-brand-text outline-none hover:underline focus-visible:shadow-focus"
                                >
                                    {t(`${base}.action`)}
                                    <ArrowRight
                                        className="size-3.5 rtl:rotate-180"
                                        aria-hidden
                                    />
                                </Link>
                            </div>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}

/* ------------------------------------------------------------------ trend chart */

const WEEKDAYS = {
    bn: ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'],
    en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
} as const;

function weekday(date: string, locale: 'bn' | 'en'): string {
    return WEEKDAYS[locale][new Date(`${date}T00:00:00Z`).getUTCDay()];
}

/** Axis max split into 3 "nice" steps (0 / 200 / 400 / 600 in Figma). */
function niceMax(value: number): number {
    if (value <= 0) {
        return 3;
    }

    const raw = value / 3;
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const step =
        [1, 2, 2.5, 5, 10].map((m) => m * pow).find((c) => c >= raw) ?? raw;

    return Math.max(3, Math.ceil(step) * 3);
}

/**
 * Stacked AI (brand/accent) + Human (status/info) bars per day — Figma 33:54826. One y-axis, 4 gridlines,
 * a 2px surface gap between the segments, hover/focus tooltip per bar, and an sr-only table view.
 */
export function AiHumanChart({
    trend,
    summary,
}: {
    trend: DashboardStats['trend'];
    summary: DashboardStats['trend_summary'];
}) {
    const t = useT();
    const locale = useLocale();
    const [active, setActive] = React.useState<number | null>(null);
    const max = niceMax(Math.max(...trend.map((d) => d.ai + d.human), 0));
    const ticks = [0, 1, 2, 3].map((i) => (max / 3) * i);
    const showWeekday = trend.length <= 7;

    return (
        <SectionCard
            className="flex-1"
            title={t('workspace.dashboard.trend.title')}
            description={t('workspace.dashboard.trend.description')}
            action={
                <div className="flex items-center gap-3" aria-hidden>
                    <Legend className="bg-accent">
                        {t('workspace.dashboard.trend.ai')}
                    </Legend>
                    <Legend className="bg-info">
                        {t('workspace.dashboard.trend.human')}
                    </Legend>
                </div>
            }
        >
            <div className="relative h-[264px] w-full" aria-hidden>
                {ticks.map((tick) => {
                    const top = 236 - (tick / max) * 200;

                    return (
                        <React.Fragment key={tick}>
                            <div
                                className={cn(
                                    'absolute inset-x-0 start-10 h-px',
                                    tick === 0 ? 'bg-muted' : 'bg-subtle',
                                )}
                                style={{ top }}
                            />
                            <span
                                className="absolute start-0 w-8 text-end text-caption text-secondary tabular"
                                style={{ top: top - 10 }}
                            >
                                {formatNumber(Math.round(tick), locale)}
                            </span>
                        </React.Fragment>
                    );
                })}
                <div className="absolute inset-y-0 start-10 end-0 flex">
                    {trend.map((day, i) => {
                        const total = day.ai + day.human;
                        const aiH = (day.ai / max) * 200;
                        const humanH = (day.human / max) * 200;
                        const label = t('workspace.dashboard.trend.tooltip', {
                            date: formatDate(day.date, locale, {
                                withYear: false,
                                timeZone: 'UTC',
                            }),
                            ai: formatNumber(day.ai, locale),
                            human: formatNumber(day.human, locale),
                        });

                        return (
                            <div
                                key={day.date}
                                className="group relative flex flex-1 flex-col items-center"
                                onMouseEnter={() => setActive(i)}
                                onMouseLeave={() => setActive(null)}
                            >
                                <div
                                    className="absolute flex w-full max-w-9 flex-col items-stretch"
                                    style={{
                                        bottom: 28,
                                        width: showWeekday ? 36 : '60%',
                                    }}
                                >
                                    {day.human > 0 ? (
                                        <div
                                            className="rounded-t-xs bg-info"
                                            style={{ height: humanH }}
                                        />
                                    ) : null}
                                    {day.human > 0 && day.ai > 0 ? (
                                        <div className="h-0.5 bg-surface" />
                                    ) : null}
                                    {day.ai > 0 ? (
                                        <div
                                            className={cn(
                                                'bg-accent',
                                                day.human === 0 &&
                                                    'rounded-t-xs',
                                            )}
                                            style={{ height: aiH }}
                                        />
                                    ) : null}
                                </div>
                                {active === i && total > 0 ? (
                                    <div
                                        className="absolute z-10 flex flex-col items-center"
                                        style={{
                                            bottom: 28 + aiH + humanH + 8,
                                        }}
                                    >
                                        <span className="rounded-sm bg-inverse px-2 py-1 text-label-sm whitespace-nowrap text-inverse">
                                            {label}
                                        </span>
                                        <span className="size-0 border-x-[5px] border-t-[5px] border-x-transparent border-t-[var(--bg-inverse)]" />
                                    </div>
                                ) : null}
                                <span
                                    className={cn(
                                        'absolute bottom-0 text-caption whitespace-nowrap text-secondary tabular',
                                        !showWeekday &&
                                            i % 5 !== 0 &&
                                            'invisible',
                                    )}
                                >
                                    {showWeekday
                                        ? weekday(day.date, locale)
                                        : localizeDigits(
                                              String(Number(day.date.slice(8))),
                                              locale,
                                          )}
                                </span>
                            </div>
                        );
                    })}
                </div>
            </div>
            <table className="sr-only">
                <caption>
                    {t('workspace.dashboard.trend.table_caption')}
                </caption>
                <thead>
                    <tr>
                        <th scope="col">
                            {t('workspace.dashboard.trend.date')}
                        </th>
                        <th scope="col">{t('workspace.dashboard.trend.ai')}</th>
                        <th scope="col">
                            {t('workspace.dashboard.trend.human')}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {trend.map((d) => (
                        <tr key={d.date}>
                            <th scope="row">{formatDate(d.date, locale)}</th>
                            <td>{formatNumber(d.ai, locale)}</td>
                            <td>{formatNumber(d.human, locale)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <SummaryTile
                    icon={<CalendarDays />}
                    label={t('workspace.dashboard.trend.busiest_day')}
                    value={
                        summary.busiest_day
                            ? `${weekday(summary.busiest_day.date, locale)} · ${formatNumber(summary.busiest_day.total, locale)}`
                            : '—'
                    }
                    unit={
                        summary.busiest_day
                            ? t('workspace.dashboard.trend.chats')
                            : undefined
                    }
                />
                <SummaryTile
                    icon={<Sparkles />}
                    label={t('workspace.dashboard.trend.ai_resolution')}
                    value={formatPercent(summary.ai_resolution_pct, locale)}
                    unit={
                        summary.ai_resolution_change_pts === null
                            ? undefined
                            : t('workspace.dashboard.kpi.points', {
                                  value: signed(
                                      summary.ai_resolution_change_pts,
                                      locale,
                                  ),
                              })
                    }
                />
                <SummaryTile
                    icon={<Users />}
                    label={t('workspace.dashboard.trend.avg_handoffs')}
                    value={formatNumber(summary.avg_handoffs_per_day, locale)}
                    unit={t('workspace.dashboard.trend.per_day')}
                />
                <SummaryTile
                    icon={<Clock />}
                    label={t('workspace.dashboard.trend.night_chats')}
                    value={formatPercent(summary.night_share_pct, locale)}
                    unit={t('workspace.dashboard.trend.of_total')}
                />
            </div>
        </SectionCard>
    );
}

export function signed(value: number, locale: 'bn' | 'en'): string {
    const abs = formatNumber(Math.abs(value), locale, {
        maximumFractionDigits: 1,
    });

    return value > 0 ? `+${abs}` : value < 0 ? `−${abs}` : abs;
}

function Legend({
    className,
    children,
}: {
    className: string;
    children: React.ReactNode;
}) {
    return (
        <span className="inline-flex items-center gap-2 text-caption text-secondary">
            <span className={cn('size-2.5 rounded-xs', className)} />
            {children}
        </span>
    );
}

function SummaryTile({
    icon,
    label,
    value,
    unit,
}: {
    icon: React.ReactNode;
    label: React.ReactNode;
    value: React.ReactNode;
    unit?: React.ReactNode;
}) {
    return (
        <div className="flex min-w-0 flex-col gap-1 rounded-md bg-subtle p-3">
            <span className="flex items-center gap-1 text-caption text-secondary [&_svg]:size-3.5 [&_svg]:shrink-0">
                {icon}
                <span className="truncate">{label}</span>
            </span>
            <span className="flex items-end gap-1 whitespace-nowrap">
                <span className="text-title text-primary tabular">{value}</span>
                {unit ? (
                    <span className="text-caption text-secondary">{unit}</span>
                ) : null}
            </span>
        </div>
    );
}

/* ------------------------------------------------------------------ usage */

export function UsageCard({
    usage,
    shared,
}: {
    usage: DashboardStats['usage'];
    /** The billing module's `usage` shared prop wins over the dashboard's fallback numbers. */
    shared?: { used: number; limit: number } | null;
}) {
    const t = useT();
    const locale = useLocale();
    const used = shared?.used ?? usage.used;
    const limit = shared?.limit ?? usage.limit;
    const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
    const maxDaily = Math.max(...usage.daily.map((d) => d.value), 1);

    return (
        <SectionCard
            className="w-full shrink-0 lg:w-[368px]"
            title={t('workspace.dashboard.usage.title')}
            description={t('workspace.dashboard.usage.plan', {
                plan: t(`workspace.dashboard.plans.${usage.plan}`),
            })}
        >
            <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                    <span className="text-label text-primary">
                        {t('workspace.dashboard.usage.plan_replies', {
                            pct: localizeDigits(String(pct), locale),
                        })}
                    </span>
                    <span className="text-caption text-secondary tabular">
                        {formatNumber(used, locale)} /{' '}
                        {formatNumber(limit, locale)}
                    </span>
                </div>
                <div
                    className="h-2 w-full overflow-hidden rounded-full bg-muted"
                    role="meter"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={pct}
                    aria-label={t('workspace.dashboard.usage.title')}
                >
                    <div
                        className={cn(
                            'h-full rounded-full',
                            pct >= 100
                                ? 'bg-danger'
                                : pct >= 80
                                  ? 'bg-warning'
                                  : 'bg-brand',
                        )}
                        style={{ width: `${pct}%` }}
                    />
                </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                <Stat
                    label={t('workspace.dashboard.usage.remaining')}
                    value={formatNumber(Math.max(0, limit - used), locale)}
                />
                <Stat
                    label={t('workspace.dashboard.usage.today')}
                    value={formatNumber(usage.today, locale)}
                />
                <Stat
                    label={t('workspace.dashboard.usage.daily_avg')}
                    value={formatNumber(usage.daily_avg, locale)}
                />
                <Stat
                    label={t('workspace.dashboard.usage.voice')}
                    value={formatNumber(usage.voice_transcriptions, locale)}
                />
            </dl>
            <div className="flex flex-col gap-2">
                <span className="text-caption text-secondary">
                    {t('workspace.dashboard.usage.daily')}
                </span>
                <div className="flex h-11 items-end gap-3" aria-hidden>
                    {usage.daily.map((d) => (
                        <div
                            key={d.date}
                            title={`${formatDate(d.date, locale, { withYear: false, timeZone: 'UTC' })}: ${formatNumber(d.value, locale)}`}
                            className="flex-1 rounded-t-xs bg-accent"
                            style={{
                                height: Math.max(
                                    2,
                                    Math.round((d.value / maxDaily) * 42),
                                ),
                            }}
                        />
                    ))}
                </div>
            </div>
            <div className="flex items-start gap-2 rounded-md bg-subtle p-3">
                <Info
                    className="mt-0.5 size-4 shrink-0 text-secondary"
                    aria-hidden
                />
                <p className="text-body-sm text-secondary">
                    {usage.exhausts_on
                        ? t('workspace.dashboard.usage.forecast', {
                              date: formatDate(usage.exhausts_on, locale, {
                                  withYear: false,
                                  timeZone: 'UTC',
                              }),
                          })
                        : t('workspace.dashboard.usage.forecast_ok')}
                </p>
            </div>
            <div className="mt-auto flex gap-2">
                <Button asChild size="sm" className="flex-1">
                    <Link href={PATHS.billing}>
                        {t('workspace.dashboard.usage.top_up')}
                    </Link>
                </Button>
                <Button
                    asChild
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                >
                    <Link href={PATHS.usage}>
                        {t('workspace.dashboard.usage.details')}
                    </Link>
                </Button>
            </div>
        </SectionCard>
    );
}

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex min-w-0 flex-col gap-0.5">
            <dt className="truncate text-caption text-secondary">{label}</dt>
            <dd className="text-h4 text-primary tabular">{value}</dd>
        </div>
    );
}

/* ------------------------------------------------------------------ channels */

const SHARE_BAR: Record<string, string> = {
    messenger: 'bg-channel-messenger',
    fb_comments: 'bg-channel-facebook',
    instagram: 'bg-channel-instagram',
    whatsapp: 'bg-channel-whatsapp',
    tiktok: 'bg-channel-tiktok',
};

export function ChannelPerformance({
    channels,
}: {
    channels: DashboardStats['channels'];
}) {
    const t = useT();
    const locale = useLocale();
    const best = [...channels.rows].sort(
        (a, b) => b.revenue_minor - a.revenue_minor,
    )[0];

    return (
        <SectionCard
            className="flex-1"
            title={t('workspace.dashboard.channels.title')}
            description={t('workspace.dashboard.channels.description')}
            action={
                <ArrowLink href={PATHS.analytics}>
                    {t('workspace.dashboard.channels.see_analytics')}
                </ArrowLink>
            }
        >
            {channels.rows.length === 0 ? (
                <EmptyState
                    size="sm"
                    icon={<MessageCircle />}
                    title={t('workspace.dashboard.channels.empty')}
                    actions={
                        <Button asChild size="sm">
                            <Link href={PATHS.channels}>
                                {t('workspace.dashboard.channels.connect')}
                            </Link>
                        </Button>
                    }
                />
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] border-collapse">
                        <thead>
                            <tr className="h-10 text-caption text-secondary">
                                <th className="rounded-s-md bg-subtle px-3 text-start font-normal">
                                    {t('workspace.dashboard.channels.channel')}
                                </th>
                                <th className="bg-subtle px-3 text-end font-normal">
                                    {t(
                                        'workspace.dashboard.channels.conversations',
                                    )}
                                </th>
                                <th className="bg-subtle px-3 text-end font-normal">
                                    {t('workspace.dashboard.channels.ai_pct')}
                                </th>
                                <th className="bg-subtle px-3 text-end font-normal">
                                    {t('workspace.dashboard.channels.orders')}
                                </th>
                                <th className="bg-subtle px-3 text-end font-normal">
                                    {t('workspace.dashboard.channels.revenue')}
                                </th>
                                <th className="rounded-e-md bg-subtle px-3 text-end font-normal">
                                    {t(
                                        'workspace.dashboard.channels.first_response',
                                    )}
                                </th>
                            </tr>
                        </thead>
                        <tbody className="text-body-sm text-primary tabular">
                            {channels.rows.map((row) => (
                                <tr
                                    key={row.id}
                                    className="h-12 border-b border-subtle"
                                >
                                    <td className="px-3">
                                        <span className="flex items-center gap-2 text-label-lg">
                                            <ChannelLogo
                                                channel={row.type}
                                                size={18}
                                            />
                                            <span className="truncate">
                                                {channelName(
                                                    t,
                                                    row.type,
                                                    row.name,
                                                )}
                                            </span>
                                        </span>
                                    </td>
                                    <td className="px-3">
                                        <span className="flex items-center justify-end gap-3">
                                            <span className="h-1.5 w-[72px] overflow-hidden rounded-full bg-muted">
                                                <span
                                                    className={cn(
                                                        'block h-full rounded-full',
                                                        SHARE_BAR[row.type] ??
                                                            'bg-brand',
                                                    )}
                                                    style={{
                                                        width: `${Math.max(3, row.share * 100)}%`,
                                                    }}
                                                />
                                            </span>
                                            {formatNumber(
                                                row.conversations,
                                                locale,
                                            )}
                                        </span>
                                    </td>
                                    <td className="px-3 text-end">
                                        {row.ai_pct === null
                                            ? '—'
                                            : formatPercent(
                                                  Math.round(row.ai_pct),
                                                  locale,
                                              )}
                                    </td>
                                    <td className="px-3 text-end">
                                        {formatNumber(row.orders, locale)}
                                    </td>
                                    <td className="px-3 text-end">
                                        {formatBDT(row.revenue_minor, locale)}
                                    </td>
                                    <td className="px-3 text-end text-secondary">
                                        {seconds(
                                            row.first_response_sec,
                                            locale,
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot className="text-label-lg text-primary tabular">
                            <tr className="h-12">
                                <th className="px-3 text-start font-medium">
                                    {t('workspace.dashboard.channels.total')}
                                </th>
                                <td className="px-3 text-end">
                                    {formatNumber(
                                        channels.total.conversations,
                                        locale,
                                    )}
                                </td>
                                <td className="px-3 text-end">
                                    {formatPercent(
                                        channels.total.ai_pct,
                                        locale,
                                    )}
                                </td>
                                <td className="px-3 text-end">
                                    {formatNumber(
                                        channels.total.orders,
                                        locale,
                                    )}
                                </td>
                                <td className="px-3 text-end">
                                    {formatBDT(
                                        channels.total.revenue_minor,
                                        locale,
                                    )}
                                </td>
                                <td className="px-3 text-end">
                                    {seconds(
                                        channels.total.first_response_sec,
                                        locale,
                                    )}
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            )}
            {best && best.revenue_minor > 0 ? (
                <div className="flex items-center gap-3 rounded-md bg-accent-subtle p-3">
                    <Sparkles
                        className="size-4 shrink-0 text-accent"
                        aria-hidden
                    />
                    <p className="flex-1 text-body-sm text-primary">
                        {t('workspace.dashboard.channels.footnote', {
                            channel: channelName(t, best.type, best.name),
                        })}
                    </p>
                    <Button asChild size="sm" variant="secondary">
                        <Link href={PATHS.channels}>
                            {t('workspace.dashboard.channels.fix')}
                        </Link>
                    </Button>
                </div>
            ) : null}
        </SectionCard>
    );
}

const HEALTH_TONE = {
    healthy: 'success',
    attention: 'warning',
    broken: 'danger',
    review: 'info',
} as const;

export function ChannelHealth({
    health,
}: {
    health: DashboardStats['channel_health'];
}) {
    const t = useT();
    const locale = useLocale();

    return (
        <SectionCard
            className="w-full shrink-0 lg:w-[368px]"
            title={t('workspace.dashboard.health.title')}
            description={t('workspace.dashboard.health.checked', {
                time: t('workspace.dashboard.updated_now'),
            })}
        >
            {health.length === 0 ? (
                <p className="py-6 text-center text-body-sm text-secondary">
                    {t('workspace.dashboard.health.empty')}
                </p>
            ) : (
                <ul className="flex flex-col">
                    {health.map((ch) => (
                        <li
                            key={ch.id}
                            className="flex items-center gap-3 border-b border-subtle py-3"
                        >
                            <ChannelLogo channel={ch.type} size={20} />
                            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                <span className="truncate text-label-lg text-primary">
                                    {channelName(t, ch.type, ch.name).replace(
                                        / DM$/,
                                        '',
                                    )}
                                </span>
                                <span className="text-caption text-secondary">
                                    {ch.ai_enabled
                                        ? t('workspace.dashboard.health.ai_on')
                                        : t(
                                              'workspace.dashboard.health.ai_off',
                                          )}
                                    {' · '}
                                    {ch.health === 'broken' && ch.last_error
                                        ? ch.last_error
                                        : ch.last_event_at
                                          ? t(
                                                'workspace.dashboard.health.last_event',
                                                {
                                                    time: formatRelative(
                                                        ch.last_event_at,
                                                        locale,
                                                    ),
                                                },
                                            )
                                          : t(
                                                'workspace.dashboard.health.no_events',
                                            )}
                                </span>
                            </div>
                            <Badge size="sm" dot tone={HEALTH_TONE[ch.health]}>
                                {t(`workspace.dashboard.health.${ch.health}`)}
                            </Badge>
                        </li>
                    ))}
                </ul>
            )}
            <div className="mt-auto">
                <ArrowLink href={PATHS.channels}>
                    {t('workspace.dashboard.health.settings')}
                </ArrowLink>
            </div>
        </SectionCard>
    );
}

/* ------------------------------------------------------------------ automations + handoffs */

export function Automations({
    automations,
    periodLabel,
}: {
    automations: DashboardStats['automations'];
    periodLabel: string;
}) {
    const t = useT();
    const locale = useLocale();

    return (
        <SectionCard
            className="flex-1"
            title={t('workspace.dashboard.automations.title')}
            description={t('workspace.dashboard.automations.description', {
                period: periodLabel,
            })}
            action={
                <ArrowLink href={PATHS.playbooks}>
                    {t('workspace.dashboard.automations.all')}
                </ArrowLink>
            }
        >
            <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse">
                    <thead>
                        <tr className="h-10 text-caption text-secondary">
                            <th className="rounded-s-md bg-subtle px-3 text-start font-normal">
                                {t('workspace.dashboard.automations.name')}
                            </th>
                            {(
                                [
                                    'runs',
                                    'messages',
                                    'orders',
                                    'revenue',
                                ] as const
                            ).map((k) => (
                                <th
                                    key={k}
                                    className="bg-subtle px-3 text-end font-normal"
                                >
                                    {t(`workspace.dashboard.automations.${k}`)}
                                </th>
                            ))}
                            <th className="rounded-e-md bg-subtle px-3 text-end font-normal">
                                {t(
                                    'workspace.dashboard.automations.conversion',
                                )}
                            </th>
                        </tr>
                    </thead>
                    <tbody className="text-body-sm text-primary tabular">
                        {automations.map((a) => {
                            const idle = !a.enabled && a.runs === 0;
                            const dash = (v: string) => (idle ? '—' : v);

                            return (
                                <tr
                                    key={a.key}
                                    className="h-16 border-b border-subtle"
                                >
                                    <td className="px-3">
                                        <span className="flex items-center gap-3">
                                            <Switch
                                                checked={a.enabled}
                                                disabled
                                                aria-label={
                                                    a.enabled
                                                        ? t(
                                                              'workspace.dashboard.automations.enabled',
                                                          )
                                                        : t(
                                                              'workspace.dashboard.automations.disabled',
                                                          )
                                                }
                                                className="disabled:opacity-100"
                                            />
                                            <span className="flex min-w-0 flex-col">
                                                <span
                                                    className={cn(
                                                        'truncate text-label-lg',
                                                        idle
                                                            ? 'text-secondary'
                                                            : 'text-primary',
                                                    )}
                                                >
                                                    {t(
                                                        `workspace.dashboard.automations.keys.${a.key}.title`,
                                                    )}
                                                </span>
                                                <span className="truncate text-caption text-secondary">
                                                    {t(
                                                        `workspace.dashboard.automations.keys.${a.key}.subtitle`,
                                                    )}
                                                </span>
                                            </span>
                                        </span>
                                    </td>
                                    <td className="px-3 text-end">
                                        {dash(formatNumber(a.runs, locale))}
                                    </td>
                                    <td className="px-3 text-end">
                                        {dash(formatNumber(a.messages, locale))}
                                    </td>
                                    <td className="px-3 text-end">
                                        {dash(formatNumber(a.orders, locale))}
                                    </td>
                                    <td className="px-3 text-end">
                                        {dash(
                                            formatBDT(a.revenue_minor, locale),
                                        )}
                                    </td>
                                    <td className="px-3">
                                        {idle ? (
                                            <span className="block text-end">
                                                —
                                            </span>
                                        ) : (
                                            <span className="flex items-center justify-end gap-3">
                                                <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                                                    <span
                                                        className="block h-full rounded-full bg-brand"
                                                        style={{
                                                            width: `${Math.min(100, Math.max(4, a.conversion_pct * 5))}%`,
                                                        }}
                                                    />
                                                </span>
                                                {formatPercent(
                                                    a.conversion_pct,
                                                    locale,
                                                )}
                                            </span>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </SectionCard>
    );
}

export function HandoffReasons({
    handoffs,
}: {
    handoffs: DashboardStats['handoff_reasons'];
}) {
    const t = useT();
    const locale = useLocale();
    const max = Math.max(...handoffs.reasons.map((r) => r.count), 1);

    return (
        <SectionCard
            className="w-full shrink-0 lg:w-[368px]"
            title={t('workspace.dashboard.handoff.title')}
            description={t('workspace.dashboard.handoff.description', {
                count: handoffs.total,
            })}
        >
            {handoffs.reasons.length === 0 ? (
                <p className="py-6 text-center text-body-sm text-secondary">
                    {t('workspace.dashboard.handoff.empty')}
                </p>
            ) : (
                <ul className="flex flex-col gap-3">
                    {handoffs.reasons.map((r) => (
                        <li key={r.reason} className="flex flex-col gap-1">
                            <span className="flex items-center justify-between gap-2">
                                <span className="truncate text-body-sm text-primary">
                                    {reasonLabel(t, r.reason)}
                                </span>
                                <span className="text-caption text-secondary tabular">
                                    {formatNumber(r.count, locale)}
                                </span>
                            </span>
                            <span className="h-2 overflow-hidden rounded-full bg-muted">
                                <span
                                    className="block h-full rounded-full bg-info"
                                    style={{
                                        width: `${(r.count / max) * 100}%`,
                                    }}
                                />
                            </span>
                        </li>
                    ))}
                </ul>
            )}
            <div className="mt-auto">
                <ArrowLink href={`${PATHS.inbox}?filter=handoff`}>
                    {t('workspace.dashboard.handoff.see_chats')}
                </ArrowLink>
            </div>
        </SectionCard>
    );
}

/* ------------------------------------------------------------------ waiting + orders */

export function WaitingChats({
    waiting,
}: {
    waiting: DashboardStats['waiting'];
}) {
    const t = useT();
    const locale = useLocale();
    const now = Date.now();

    return (
        <SectionCard
            className="flex-1"
            title={t('workspace.dashboard.waiting.title')}
            description={t('workspace.dashboard.waiting.description')}
            action={
                waiting.count > 0 ? (
                    <Badge tone="warning" dot>
                        {t('workspace.dashboard.waiting.count', {
                            count: waiting.count,
                        })}
                    </Badge>
                ) : undefined
            }
        >
            {waiting.items.length === 0 ? (
                <EmptyState
                    size="sm"
                    tone="success"
                    icon={<MessageCircle />}
                    title={t('workspace.dashboard.waiting.empty_title')}
                    description={t('workspace.dashboard.waiting.empty_body')}
                />
            ) : (
                <ul className="flex flex-col">
                    {waiting.items.map((c) => {
                        const minutes = c.waiting_since
                            ? now - new Date(c.waiting_since).getTime()
                            : 0;

                        return (
                            <li
                                key={c.id}
                                className="flex items-start gap-3 border-b border-subtle py-3"
                            >
                                <Avatar
                                    name={c.contact_name}
                                    src={c.avatar_url}
                                    channel={c.channel_type}
                                    size="md"
                                    tone="auto"
                                />
                                <div className="flex min-w-0 flex-1 flex-col gap-1">
                                    <span className="flex min-w-0 items-center gap-2">
                                        <span className="truncate text-label-lg text-primary">
                                            {c.contact_name}
                                        </span>
                                        {c.handoff_reason ? (
                                            <Badge size="sm">
                                                {reasonLabel(
                                                    t,
                                                    c.handoff_reason,
                                                )}
                                            </Badge>
                                        ) : null}
                                    </span>
                                    <span className="truncate text-body-sm text-secondary">
                                        {c.preview}
                                    </span>
                                </div>
                                <div className="flex shrink-0 flex-col items-end gap-2">
                                    {c.waiting_since ? (
                                        <Badge
                                            size="sm"
                                            dot
                                            tone={
                                                minutes > 5 * 60_000
                                                    ? 'warning'
                                                    : 'info'
                                            }
                                        >
                                            {t(
                                                'workspace.dashboard.waiting.waiting_for',
                                                {
                                                    time: formatDuration(
                                                        minutes,
                                                        locale,
                                                    ),
                                                },
                                            )}
                                        </Badge>
                                    ) : null}
                                    <Button
                                        asChild
                                        size="sm"
                                        variant="secondary"
                                    >
                                        <Link href={`${PATHS.inbox}/${c.id}`}>
                                            {t(
                                                'workspace.dashboard.waiting.reply',
                                            )}
                                        </Link>
                                    </Button>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </SectionCard>
    );
}

const ORDER_CHIP: Record<string, OrderStatus> = {
    draft: 'draft',
    pending_confirmation: 'pending',
    pending: 'pending',
    confirmed: 'confirmed',
    packed: 'packed',
    shipped: 'shipped',
    delivered: 'delivered',
    returned: 'returned',
    cancelled: 'cancelled',
};

export function RecentOrders({
    orders,
}: {
    orders: DashboardStats['recent_orders'];
}) {
    const t = useT();
    const locale = useLocale();

    return (
        <SectionCard
            className="w-full shrink-0 lg:w-[368px]"
            title={t('workspace.dashboard.orders.title')}
            description={t('workspace.dashboard.orders.description')}
            action={
                <Button asChild variant="ghost" size="sm">
                    <Link href={PATHS.orders}>
                        {t('workspace.dashboard.orders.all')}
                    </Link>
                </Button>
            }
        >
            {orders.length === 0 ? (
                <EmptyState
                    size="sm"
                    icon={<ImageIcon />}
                    title={t('workspace.dashboard.orders.empty_title')}
                    description={t('workspace.dashboard.orders.empty_body')}
                />
            ) : (
                <ul className="flex flex-col gap-4">
                    {orders.map((o) => (
                        <li key={o.id}>
                            <Link
                                href={`${PATHS.orders}/${o.id}`}
                                className="flex items-start gap-3 rounded-md outline-none focus-visible:shadow-focus"
                            >
                                <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-brand-subtle text-brand-text">
                                    {o.image_url ? (
                                        <img
                                            src={o.image_url}
                                            alt=""
                                            className="size-full object-cover"
                                        />
                                    ) : (
                                        <ImageIcon
                                            className="size-5"
                                            aria-hidden
                                        />
                                    )}
                                </span>
                                <span className="flex min-w-0 flex-1 flex-col gap-1">
                                    <span className="truncate text-label-lg text-primary">
                                        {o.title ?? `#${o.number}`}
                                        {o.quantity > 1
                                            ? ` ×${localizeDigits(String(o.quantity), locale)}`
                                            : ''}
                                        {o.extra_items > 0
                                            ? ` ${t('workspace.dashboard.orders.more_items', { count: o.extra_items })}`
                                            : ''}
                                    </span>
                                    <span className="truncate text-caption text-secondary">
                                        <span className="font-mono-id">
                                            #{o.number}
                                        </span>{' '}
                                        · {o.customer_name}
                                    </span>
                                </span>
                                <span className="flex shrink-0 flex-col items-end gap-1">
                                    <span className="text-label-lg text-primary tabular">
                                        {formatBDT(o.total_minor, locale)}
                                    </span>
                                    <OrderStatusChip
                                        status={
                                            ORDER_CHIP[o.status] ?? 'pending'
                                        }
                                    />
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </SectionCard>
    );
}
