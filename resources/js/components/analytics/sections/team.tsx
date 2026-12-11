import {
    AlertTriangle,
    Check,
    Clock,
    Sparkles,
    Star,
    Timer,
    UsersRound,
} from 'lucide-react';
import {
    Avatar,
    Badge,
    Button,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui';
import { hasTranslation, useLocale, useT } from '@/i18n';
import { localizeDigits } from '@/lib/format';
import {
    C,
    ChartCard,
    CsvButton,
    Bars,
    LegendItem,
    MiniBar,
    axisNumber,
} from '../charts';
import { useAnalytics, useCsvHref } from '../context';
import {
    clockHour,
    fmtCount,
    fmtMoney,
    fmtPct,
    fmtSeconds,
    hourSlot,
} from '../format';
import { KpiGrid } from '../kpis';
import type { AgentRow, TeamData } from '../types';
import { InsightCard } from './overview';

export function Team({ data }: { data: TeamData }) {
    const t = useT();
    const locale = useLocale();
    const { canExport } = useAnalytics();
    const csv = useCsvHref('team');
    const k = data.kpis;
    const sla = Number(k.first_response.meta.target ?? 300);

    const peak = [...data.hourly]
        .filter((h) => h.understaffed && h.handoffs > 0)
        .sort((a, b) => b.handoffs - a.handoffs)[0];
    const maxAgents = Math.max(1, ...data.hourly.map((h) => h.agents));

    return (
        <div className="flex flex-col gap-4">
            <KpiGrid
                items={[
                    {
                        kpi: k.team_handled,
                        label: t('analytics.kpi.team_handled'),
                        icon: <UsersRound />,
                        comparison: t('analytics.kpi.team_handled_cmp'),
                    },
                    {
                        kpi: k.first_response,
                        label: t('analytics.kpi.human_first_response'),
                        icon: <Clock />,
                        comparison: t('analytics.kpi.human_first_response_cmp'),
                    },
                    {
                        kpi: k.resolution_time,
                        label: t('analytics.kpi.resolution_time'),
                        icon: <Timer />,
                        comparison: t('analytics.kpi.resolution_time_cmp'),
                    },
                    {
                        kpi: k.csat,
                        label: t('analytics.kpi.team_csat'),
                        icon: <Star />,
                        comparison: t('analytics.kpi.team_csat_cmp', {
                            count: fmtCount(
                                k.csat.meta.ratings as number,
                                locale,
                            ),
                        }),
                    },
                ]}
            />

            <ChartCard
                title={t('analytics.team.leaderboard_title')}
                description={t('analytics.team.leaderboard_subtitle')}
                action={<CsvButton href={csv} disabled={!canExport} />}
            >
                <TableContainer className="border-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {t('analytics.team.col_agent')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.team.col_chats')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.team.col_first_response')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.team.col_resolution')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.team.col_sla')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.team.col_csat')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.team.col_orders')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.team.col_revenue')}
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data.agents.length === 0 ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={8}
                                        className="py-8 text-center text-secondary"
                                    >
                                        {t('analytics.team.no_agents')}
                                    </TableCell>
                                </TableRow>
                            ) : (
                                data.agents.map((a) => (
                                    <AgentLine
                                        key={a.user_id}
                                        row={a}
                                        sla={sla}
                                    />
                                ))
                            )}
                            <AgentLine row={data.ai} sla={sla} ai />
                        </TableBody>
                    </Table>
                </TableContainer>
            </ChartCard>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard
                    className="xl:col-span-2"
                    title={t('analytics.team.hourly_title')}
                    description={t('analytics.team.hourly_subtitle')}
                    legend={
                        <>
                            <LegendItem
                                color={C.human}
                                label={t('analytics.team.handoff_chats')}
                            />
                            <LegendItem
                                color={C.warning}
                                label={t('analytics.team.understaffed')}
                            />
                        </>
                    }
                >
                    <Bars
                        data={data.hourly}
                        xKey="hour"
                        xFormat={(h) =>
                            localizeDigits(String(h).padStart(2, '0'), locale)
                        }
                        yFormat={(v) => axisNumber(v, locale)}
                        stacked={false}
                        height={200}
                        tooltipTitle={(r) =>
                            `${clockHour(r.hour, locale)} · ${t('analytics.team.online_agents')}: ${localizeDigits(String(r.agents), locale)}`
                        }
                        series={[
                            {
                                key: 'handoffs',
                                label: t('analytics.team.handoff_chats'),
                                color: C.human,
                            },
                        ]}
                        cellColor={(r) =>
                            r.understaffed ? C.warning : undefined
                        }
                    />
                    {/* Agents online as its own strip on the same hour axis (no dual axis). */}
                    <div className="flex flex-col gap-1">
                        <span className="text-caption text-secondary">
                            {t('analytics.team.online_agents')}
                        </span>
                        <div
                            className="grid gap-[3px] ps-11 pe-2"
                            style={{
                                gridTemplateColumns:
                                    'repeat(24, minmax(0, 1fr))',
                            }}
                        >
                            {data.hourly.map((h) => (
                                <span
                                    key={h.hour}
                                    title={`${clockHour(h.hour, locale)} · ${localizeDigits(String(h.agents), locale)}`}
                                    className="h-3 rounded-xs"
                                    style={{
                                        background:
                                            h.agents > 0
                                                ? `color-mix(in srgb, var(--text-secondary) ${Math.round(15 + (h.agents / maxAgents) * 60)}%, transparent)`
                                                : 'var(--bg-subtle)',
                                    }}
                                />
                            ))}
                        </div>
                    </div>
                    {peak ? (
                        <p className="flex gap-2 rounded-md bg-warning-subtle px-3 py-2.5 text-body-sm text-warning-text">
                            <AlertTriangle
                                className="mt-0.5 size-4 shrink-0"
                                aria-hidden
                            />
                            {t('analytics.team.hourly_warning', {
                                hours: hourSlot(peak.hour, locale),
                            })}
                        </p>
                    ) : null}
                </ChartCard>

                <section
                    className="flex flex-col gap-3"
                    aria-labelledby="analytics-team-tips"
                >
                    <h3
                        id="analytics-team-tips"
                        className="flex items-center gap-2 text-title text-primary"
                    >
                        <Sparkles
                            className="size-4 text-accent-text"
                            aria-hidden
                        />
                        {t('analytics.team.tips_title')}
                    </h3>
                    {data.tips.map((tip) => (
                        <InsightCard
                            key={tip.key}
                            base="analytics.team.tips"
                            item={tip}
                        />
                    ))}
                </section>
            </div>
        </div>
    );
}

function AgentLine({
    row,
    sla,
    ai,
}: {
    row: AgentRow;
    sla: number;
    ai?: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const slow = row.first_response !== null && row.first_response > sla;

    return (
        <TableRow
            className={
                ai ? 'bg-accent-subtle hover:bg-accent-subtle' : undefined
            }
        >
            <TableCell>
                <div className="flex items-center gap-3">
                    {ai ? (
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-on-brand">
                            <Sparkles className="size-4" aria-hidden />
                        </span>
                    ) : (
                        <Avatar name={row.name ?? ''} size="sm" />
                    )}
                    <div className="flex min-w-0 flex-col">
                        <span className="truncate text-label-lg text-primary">
                            {ai ? t('analytics.team.ai_name') : row.name}
                        </span>
                        <span className="truncate text-caption text-tertiary">
                            {ai
                                ? t('analytics.team.ai_sub')
                                : [
                                      row.role
                                          ? t(
                                                `analytics.team.roles.${row.role}`,
                                            )
                                          : null,
                                      row.availability
                                          ? t(
                                                `analytics.team.availability.${row.availability}`,
                                            )
                                          : null,
                                  ]
                                      .filter(Boolean)
                                      .join(' · ')}
                        </span>
                    </div>
                </div>
            </TableCell>
            <TableCell align="end" className="tabular">
                {fmtCount(row.chats, locale)}
            </TableCell>
            <TableCell
                align="end"
                className={slow ? 'text-warning-text tabular' : 'tabular'}
            >
                {fmtSeconds(row.first_response, locale)}
            </TableCell>
            <TableCell align="end" className="tabular">
                {fmtSeconds(row.resolution, locale)}
            </TableCell>
            <TableCell align="end">
                <span className="inline-flex items-center gap-2 tabular">
                    {ai ? null : (
                        <MiniBar
                            value={row.within_sla}
                            color={
                                (row.within_sla ?? 0) < 60
                                    ? C.warning
                                    : C.success
                            }
                        />
                    )}
                    {fmtPct(row.within_sla, locale)}
                </span>
            </TableCell>
            <TableCell align="end">
                {row.csat === null ? (
                    '—'
                ) : (
                    <span className="inline-flex items-center gap-1 tabular">
                        <Star
                            className="size-3.5 text-warning-text"
                            aria-hidden
                        />
                        {localizeDigits(row.csat.toFixed(1), locale)}
                    </span>
                )}
            </TableCell>
            <TableCell align="end" className="tabular">
                {fmtCount(row.orders, locale)}
            </TableCell>
            <TableCell align="end" className="tabular">
                {fmtMoney(row.revenue_minor, locale)}
            </TableCell>
        </TableRow>
    );
}

/** Figma 40:14036 — Team tab on a plan without team analytics. */
export function TeamLocked({
    upgradeHref,
    plansHref,
}: {
    upgradeHref?: string | null;
    plansHref?: string | null;
}) {
    const t = useT();
    const list = [0, 1, 2, 3, 4, 5]
        .map((i) => `analytics.team.locked_points.${i}`)
        .filter((k) => hasTranslation(k))
        .map((k) => t(k));

    return (
        <div className="relative">
            <div
                className="pointer-events-none grid grid-cols-1 gap-4 opacity-60 blur-sm select-none sm:grid-cols-2 xl:grid-cols-4"
                aria-hidden
            >
                {Array.from({ length: 4 }, (_, i) => (
                    <div
                        key={i}
                        className="h-36 rounded-lg border border-default bg-surface"
                    />
                ))}
                <div className="h-72 rounded-lg border border-default bg-surface sm:col-span-2 xl:col-span-4" />
            </div>
            <div className="absolute inset-0 flex items-start justify-center pt-10">
                <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-xl border border-default bg-surface-raised p-8 text-center shadow-lg">
                    <span className="flex size-14 items-center justify-center rounded-full bg-brand-subtle text-brand-text">
                        <UsersRound className="size-6" aria-hidden />
                    </span>
                    <Badge tone="brand">{t('analytics.team.pro_badge')}</Badge>
                    <h3 className="text-h4 text-primary">
                        {t('analytics.team.locked_title')}
                    </h3>
                    <p className="text-body text-secondary">
                        {t('analytics.team.locked_body')}
                    </p>
                    <ul className="flex flex-col gap-2 self-stretch text-start">
                        {list.map((p) => (
                            <li
                                key={p}
                                className="flex items-center gap-2 text-body-sm text-primary"
                            >
                                <Check
                                    className="size-4 text-success-text"
                                    aria-hidden
                                />
                                {p}
                            </li>
                        ))}
                    </ul>
                    <div className="flex flex-wrap justify-center gap-2">
                        {plansHref ? (
                            <Button asChild variant="secondary">
                                <a href={plansHref}>
                                    {t('analytics.team.compare_plans')}
                                </a>
                            </Button>
                        ) : null}
                        {upgradeHref ? (
                            <Button asChild>
                                <a href={upgradeHref}>
                                    {t('analytics.team.upgrade')}
                                </a>
                            </Button>
                        ) : (
                            <Button disabled>
                                {t('analytics.team.upgrade')}
                            </Button>
                        )}
                    </div>
                    <p className="text-caption text-tertiary">
                        {t('analytics.team.refund_note')}
                    </p>
                </div>
            </div>
        </div>
    );
}
