import { Link } from '@inertiajs/react';
import {
    AlertCircle,
    ArrowRight,
    Eye,
    Plus,
    Sparkles,
    ThumbsDown,
    ThumbsUp,
    UsersRound,
} from 'lucide-react';
import {
    Avatar,
    Button,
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
import { formatRelative } from '@/lib/format';
import {
    C,
    ChartCard,
    CsvButton,
    LegendItem,
    LineTrend,
    MeterRow,
} from '../charts';
import { useAnalytics, useCsvHref } from '../context';
import { channelMark, fmtCount, fmtPct, shortDay } from '../format';
import { KpiGrid } from '../kpis';
import type { AiData } from '../types';

export function AiPerformance({ data }: { data: AiData }) {
    const t = useT();
    const locale = useLocale();
    const { canExport } = useAnalytics();
    const csv = useCsvHref('unanswered');
    const k = data.kpis;
    const pct = (v: number) => fmtPct(v, locale);

    return (
        <div className="flex flex-col gap-4">
            <KpiGrid
                items={[
                    {
                        kpi: k.ai_resolution,
                        label: t('analytics.kpi.ai_resolution'),
                        icon: <Sparkles />,
                        tone: 'ai',
                        comparison: t('analytics.kpi.ai_resolution_ai_cmp'),
                    },
                    {
                        kpi: k.handoff_rate,
                        label: t('analytics.kpi.handoff_rate'),
                        icon: <UsersRound />,
                        comparison: t('analytics.kpi.handoff_rate_cmp', {
                            count: fmtCount(
                                k.handoff_rate.meta.handoffs as number,
                                locale,
                            ),
                        }),
                    },
                    {
                        kpi: k.dislike_rate,
                        label: t('analytics.kpi.dislike_rate'),
                        icon: <ThumbsDown />,
                        comparison: t('analytics.kpi.dislike_rate_cmp', {
                            count: fmtCount(
                                k.dislike_rate.meta.dislikes as number,
                                locale,
                            ),
                            ratings: fmtCount(
                                k.dislike_rate.meta.ratings as number,
                                locale,
                            ),
                        }),
                    },
                    {
                        kpi: k.unanswered,
                        label: t('analytics.kpi.unanswered'),
                        icon: <AlertCircle />,
                        comparison: t('analytics.kpi.unanswered_cmp'),
                    },
                ]}
            />

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard
                    className="xl:col-span-2"
                    title={t('analytics.ai.trend_title')}
                    description={t('analytics.ai.trend_subtitle', {
                        goal: data.goal,
                    })}
                    legend={
                        <>
                            <LegendItem
                                color={C.ai}
                                label={t('analytics.ai.resolution')}
                            />
                            <LegendItem
                                color={C.human}
                                label={t('analytics.ai.handoff')}
                            />
                            <LegendItem
                                color={C.success}
                                dashed
                                label={t('analytics.ai.goal', {
                                    goal: data.goal,
                                })}
                            />
                        </>
                    }
                >
                    <LineTrend
                        data={data.daily}
                        xKey="date"
                        xFormat={(d) => shortDay(d, locale)}
                        yFormat={pct}
                        yMax={100}
                        tooltipTitle={(r) => shortDay(r.date, locale, true)}
                        references={[{ y: data.goal, color: C.success }]}
                        series={[
                            {
                                key: 'resolution',
                                label: t('analytics.ai.resolution'),
                                color: C.ai,
                            },
                            {
                                key: 'handoff',
                                label: t('analytics.ai.handoff'),
                                color: C.human,
                            },
                        ]}
                    />
                </ChartCard>

                <ChartCard
                    title={t('analytics.ai.reasons_title')}
                    description={t('analytics.ai.reasons_subtitle', {
                        count: fmtCount(data.reasons.total, locale),
                    })}
                >
                    <div className="flex flex-col gap-4">
                        {data.reasons.rows.map((r) => (
                            <MeterRow
                                key={r.reason}
                                label={t(`analytics.ai.reasons.${r.reason}`)}
                                value={fmtCount(r.count, locale)}
                                sub={fmtPct(r.share, locale)}
                                share={r.share}
                                color={C.human}
                            />
                        ))}
                    </div>
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard
                    className="xl:col-span-2"
                    title={t('analytics.ai.unanswered_title')}
                    description={t('analytics.ai.unanswered_subtitle')}
                    action={<CsvButton href={csv} disabled={!canExport} />}
                >
                    {data.unanswered.rows.length === 0 ? (
                        <p className="rounded-md bg-subtle px-4 py-8 text-center text-body-sm text-secondary">
                            {t('analytics.ai.no_unanswered')}
                        </p>
                    ) : (
                        <TableContainer className="border-0">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>
                                            {t('analytics.ai.col_question')}
                                        </TableHead>
                                        <TableHead align="end">
                                            {t('analytics.ai.col_times')}
                                        </TableHead>
                                        <TableHead align="end">
                                            {t('analytics.ai.col_last')}
                                        </TableHead>
                                        <TableHead align="end">
                                            <span className="sr-only">
                                                {t('analytics.ai.add_answer')}
                                            </span>
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {data.unanswered.rows.map((r) => (
                                        <TableRow key={r.question}>
                                            <TableCell>
                                                <span className="flex items-center gap-2">
                                                    <ChannelLogo
                                                        channel={channelMark(
                                                            r.channel,
                                                        )}
                                                        size={16}
                                                    />
                                                    <span className="line-clamp-2 text-body text-primary">
                                                        {r.question}
                                                    </span>
                                                </span>
                                            </TableCell>
                                            <TableCell
                                                align="end"
                                                className="tabular"
                                            >
                                                {fmtCount(r.count, locale)}
                                            </TableCell>
                                            <TableCell
                                                align="end"
                                                className="whitespace-nowrap text-secondary"
                                            >
                                                {formatRelative(
                                                    r.last_at,
                                                    locale,
                                                )}
                                            </TableCell>
                                            <TableCell align="end">
                                                {data.links.knowledge ? (
                                                    <Button
                                                        asChild
                                                        variant="secondary"
                                                        size="sm"
                                                    >
                                                        <Link
                                                            href={
                                                                data.links
                                                                    .knowledge
                                                            }
                                                        >
                                                            <Plus />
                                                            {t(
                                                                'analytics.ai.add_answer',
                                                            )}
                                                        </Link>
                                                    </Button>
                                                ) : null}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                </ChartCard>

                <ChartCard
                    title={t('analytics.ai.feedback_title')}
                    description={t('analytics.ai.feedback_subtitle')}
                >
                    <div className="grid grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1 rounded-md bg-success-subtle p-4">
                            <span className="flex items-center gap-1.5 text-caption text-success-text">
                                <ThumbsUp className="size-3.5" aria-hidden />
                                {t('analytics.ai.likes')}
                            </span>
                            <span className="text-h3 text-success-text tabular">
                                {fmtCount(data.feedback.likes, locale)}
                            </span>
                        </div>
                        <div className="flex flex-col gap-1 rounded-md bg-danger-subtle p-4">
                            <span className="flex items-center gap-1.5 text-caption text-danger-text">
                                <ThumbsDown className="size-3.5" aria-hidden />
                                {t('analytics.ai.dislikes')}
                            </span>
                            <span className="text-h3 text-danger-text tabular">
                                {fmtCount(data.feedback.dislikes, locale)}
                            </span>
                        </div>
                    </div>
                    {data.feedback.recent.length ? (
                        <div className="flex flex-col gap-3">
                            <p className="text-label text-secondary">
                                {t('analytics.ai.recent_dislikes')}
                            </p>
                            {data.feedback.recent.map((f) => (
                                <div
                                    key={f.conversation_id + f.at}
                                    className="flex gap-3 rounded-md border border-default p-3"
                                >
                                    <Avatar name={f.contact} size="sm" />
                                    <div className="flex min-w-0 flex-col">
                                        <span className="text-label text-primary">
                                            {f.contact}
                                        </span>
                                        {f.note ? (
                                            <span className="text-body-sm text-secondary">
                                                “{f.note}”
                                            </span>
                                        ) : null}
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-body-sm text-secondary">
                            {t('analytics.ai.no_feedback')}
                        </p>
                    )}
                    {data.links.inbox ? (
                        <Link
                            href={data.links.inbox}
                            className="inline-flex items-center gap-1.5 self-start text-label text-primary hover:underline"
                        >
                            <Eye className="size-4" aria-hidden />
                            {t('analytics.ai.review_conversations')}
                            <ArrowRight className="size-3.5" aria-hidden />
                        </Link>
                    ) : null}
                </ChartCard>
            </div>
        </div>
    );
}
