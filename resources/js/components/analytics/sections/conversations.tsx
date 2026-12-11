import { Link } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowRight,
    CheckCircle2,
    CircleCheck,
    Image as ImageIcon,
    Inbox,
    MessageCircle,
    Mic,
    Sticker,
} from 'lucide-react';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { hasTranslation } from '@/i18n';
import {
    C,
    ChartCard,
    CsvButton,
    Bars,
    LegendItem,
    MeterRow,
    MiniBar,
    axisNumber,
} from '../charts';
import { useAnalytics, useCsvHref } from '../context';
import {
    channelColor,
    channelLabel,
    dayRange,
    fmtCount,
    fmtPct,
    fmtSeconds,
} from '../format';
import { KpiGrid } from '../kpis';
import type { ChannelKey, ConversationsData } from '../types';
import { CHANNELS } from '../types';

const STATUS_COLOR: Record<string, string> = {
    ai_resolved: C.ai,
    team_resolved: C.success,
    open: C.human,
    snoozed: C.previous,
    waiting: C.warning,
};

const SLOW = new Set(['1_5m', '5_15m', 'gt15m']);

export function Conversations({ data }: { data: ConversationsData }) {
    const t = useT();
    const locale = useLocale();
    const { filters, canExport } = useAnalytics();
    const intentsCsv = useCsvHref('intents');
    const k = data.kpis;
    const channels: ChannelKey[] = filters.channels.length
        ? filters.channels
        : CHANNELS;
    const weekly = data.weekly.map((w) => ({
        ...w,
        label: dayRange(w.from, w.to, locale),
        ...w.channels,
    }));

    return (
        <div className="flex flex-col gap-4">
            <KpiGrid
                items={[
                    {
                        kpi: k.new,
                        label: t('analytics.kpi.new_conversations'),
                        icon: <MessageCircle />,
                        comparison: t('analytics.kpi.new_conversations_cmp', {
                            count: fmtCount(
                                k.new.meta.daily_avg as number,
                                locale,
                            ),
                        }),
                    },
                    {
                        kpi: k.resolved,
                        label: t('analytics.kpi.resolved'),
                        icon: <CircleCheck />,
                        comparison: t('analytics.kpi.resolved_cmp', {
                            ai: fmtCount(k.resolved.meta.ai as number, locale),
                            human: fmtCount(
                                k.resolved.meta.human as number,
                                locale,
                            ),
                        }),
                    },
                    {
                        kpi: k.messages_per_chat,
                        label: t('analytics.kpi.messages_per_chat'),
                        icon: <MessageCircle />,
                        comparison: t('analytics.kpi.messages_per_chat_cmp'),
                    },
                    {
                        kpi: k.open_now,
                        label: t('analytics.kpi.open_now'),
                        icon: <Inbox />,
                        comparison: t('analytics.kpi.open_now_cmp', {
                            count: fmtCount(
                                k.open_now.meta.snoozed as number,
                                locale,
                            ),
                        }),
                    },
                ]}
            />

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard
                    className="xl:col-span-2"
                    title={t('analytics.conversations.weekly_title')}
                    description={t('analytics.conversations.weekly_subtitle')}
                >
                    <div className="flex flex-wrap gap-4">
                        {channels.map((c) => (
                            <LegendItem
                                key={c}
                                color={channelColor(c)}
                                label={channelLabel(c)}
                            />
                        ))}
                    </div>
                    <Bars
                        data={weekly}
                        xKey="label"
                        xFormat={(v) => v}
                        yFormat={(v) => axisNumber(v, locale)}
                        height={240}
                        series={channels.map((c) => ({
                            key: c,
                            label: channelLabel(c),
                            color: channelColor(c),
                        }))}
                    />
                </ChartCard>

                <ChartCard
                    title={t('analytics.conversations.status_title')}
                    description={t('analytics.conversations.status_subtitle', {
                        days: filters.days,
                    })}
                >
                    <div className="flex flex-col gap-4">
                        {data.status.rows.map((r) => (
                            <MeterRow
                                key={r.key}
                                label={t(
                                    `analytics.conversations.status.${r.key}`,
                                )}
                                value={fmtCount(r.value, locale)}
                                sub={fmtPct(r.share, locale)}
                                share={r.share}
                                color={STATUS_COLOR[r.key]}
                            />
                        ))}
                    </div>
                    {data.status.window_expired > 0 ? (
                        <p className="flex gap-2 rounded-md bg-warning-subtle px-3 py-2.5 text-body-sm text-warning-text">
                            <AlertTriangle
                                className="mt-0.5 size-4 shrink-0"
                                aria-hidden
                            />
                            {t('analytics.conversations.window_tip', {
                                count: data.status.window_expired,
                            })}
                        </p>
                    ) : null}
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard
                    className="xl:col-span-2"
                    title={t('analytics.conversations.intents_title')}
                    description={t('analytics.conversations.intents_subtitle')}
                    action={
                        <div className="flex items-center gap-1">
                            <CsvButton
                                href={intentsCsv}
                                disabled={!canExport}
                            />
                            {data.links.knowledge ? (
                                <Link
                                    href={data.links.knowledge}
                                    className="inline-flex items-center gap-1 px-2 text-label text-primary hover:underline"
                                >
                                    {t('analytics.conversations.all_intents')}
                                    <ArrowRight
                                        className="size-3.5"
                                        aria-hidden
                                    />
                                </Link>
                            ) : null}
                        </div>
                    }
                >
                    {data.intents.length === 0 ? (
                        <p className="rounded-md bg-subtle px-4 py-8 text-center text-body-sm text-secondary">
                            {t('analytics.conversations.no_intents')}
                        </p>
                    ) : (
                        <TableContainer className="border-0">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>
                                            {t(
                                                'analytics.conversations.col_intent',
                                            )}
                                        </TableHead>
                                        <TableHead align="end">
                                            {t(
                                                'analytics.conversations.col_conversations',
                                            )}
                                        </TableHead>
                                        <TableHead align="end">
                                            {t(
                                                'analytics.conversations.col_ai_resolution',
                                            )}
                                        </TableHead>
                                        <TableHead align="end">
                                            {t(
                                                'analytics.conversations.col_response',
                                            )}
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {data.intents.map((r) => (
                                        <TableRow key={r.intent}>
                                            <TableCell>
                                                <div className="flex flex-col">
                                                    <span className="text-label-lg text-primary">
                                                        {hasTranslation(
                                                            `analytics.conversations.intent_names.${r.intent}`,
                                                        )
                                                            ? t(
                                                                  `analytics.conversations.intent_names.${r.intent}`,
                                                              )
                                                            : r.intent}
                                                    </span>
                                                    <span className="font-mono text-caption text-tertiary">
                                                        {r.intent}
                                                    </span>
                                                </div>
                                            </TableCell>
                                            <TableCell align="end">
                                                <span className="inline-flex items-center gap-2 tabular">
                                                    <MiniBar value={r.share} />
                                                    {fmtCount(
                                                        r.conversations,
                                                        locale,
                                                    )}
                                                </span>
                                            </TableCell>
                                            <TableCell align="end">
                                                <span className="inline-flex items-center gap-2 tabular">
                                                    <MiniBar
                                                        value={r.ai_resolution}
                                                        color={
                                                            (r.ai_resolution ??
                                                                0) < 50
                                                                ? C.warning
                                                                : C.ai
                                                        }
                                                    />
                                                    {fmtPct(
                                                        r.ai_resolution,
                                                        locale,
                                                    )}
                                                </span>
                                            </TableCell>
                                            <TableCell
                                                align="end"
                                                className="tabular"
                                            >
                                                {fmtSeconds(
                                                    r.response_seconds,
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
                    title={t('analytics.conversations.frt_title')}
                    description={t('analytics.conversations.frt_subtitle')}
                >
                    <Bars
                        data={data.first_response.buckets.map((b) => ({
                            ...b,
                            label: t(
                                `analytics.conversations.frt_buckets.${b.key}`,
                            ),
                        }))}
                        xKey="label"
                        xFormat={(v) => v}
                        yFormat={(v) => axisNumber(v, locale)}
                        stacked={false}
                        height={200}
                        series={[
                            {
                                key: 'value',
                                label: t(
                                    'analytics.conversations.col_conversations',
                                ),
                                color: C.primary,
                            },
                        ]}
                        cellColor={(row) =>
                            SLOW.has(row.key) ? C.warning : undefined
                        }
                    />
                    {data.first_response.within_minute !== null ? (
                        <p className="flex gap-2 rounded-md bg-subtle px-3 py-2.5 text-body-sm text-secondary">
                            <CheckCircle2
                                className="mt-0.5 size-4 shrink-0 text-success-text"
                                aria-hidden
                            />
                            {t('analytics.conversations.frt_note', {
                                pct: fmtPct(
                                    data.first_response.within_minute,
                                    locale,
                                ),
                            })}
                        </p>
                    ) : null}
                </ChartCard>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {data.message_types.map((m) => {
                    const Icon =
                        { text: MessageCircle, image: ImageIcon, voice: Mic }[
                            m.type
                        ] ?? Sticker;
                    const sub =
                        m.type === 'image' && m.extra !== null
                            ? t('analytics.conversations.type_image_extra', {
                                  count: fmtCount(m.count, locale),
                                  pct: fmtPct(m.extra, locale),
                              })
                            : m.type === 'voice' && m.extra !== null
                              ? t('analytics.conversations.type_voice_extra', {
                                    count: fmtCount(m.count, locale),
                                    pct: fmtPct(m.extra, locale),
                                })
                              : t('analytics.conversations.type_count', {
                                    count: fmtCount(m.count, locale),
                                });

                    return (
                        <div
                            key={m.type}
                            className="flex items-center gap-3 rounded-lg border border-default bg-surface p-4 shadow-xs"
                        >
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-subtle text-brand-text">
                                <Icon className="size-4" aria-hidden />
                            </span>
                            <div className="flex min-w-0 flex-col">
                                <span className="text-caption text-secondary">
                                    {t(
                                        `analytics.conversations.types.${m.type}`,
                                    )}
                                </span>
                                <span className="text-h4 text-primary tabular">
                                    {fmtPct(m.share, locale)}
                                </span>
                                <span className="truncate text-caption text-tertiary">
                                    {sub}
                                </span>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
