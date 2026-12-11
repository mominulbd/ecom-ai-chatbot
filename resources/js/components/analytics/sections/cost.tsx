import {
    CheckCircle2,
    CreditCard,
    Globe,
    Image as ImageIcon,
    Info,
    Megaphone,
    MessageCircle,
    Mic,
    Sparkles,
    XCircle,
    Zap,
} from 'lucide-react';
import * as React from 'react';
import {
    Alert,
    Badge,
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
import { formatCompact, formatDate } from '@/lib/format';
import {
    C,
    ChartCard,
    CsvButton,
    LegendItem,
    LineTrend,
    MeterRow,
    axisNumber,
} from '../charts';
import { useAnalytics, useCsvHref } from '../context';
import { fmtCount, fmtMoney, fmtPct, shortDay } from '../format';
import { KpiGrid } from '../kpis';
import type { CostData } from '../types';

const FEATURE_ICON: Record<string, React.ReactNode> = {
    dm: <MessageCircle />,
    comment: <Megaphone />,
    image: <ImageIcon />,
    voice: <Mic />,
};

export function Cost({ data }: { data: CostData }) {
    const t = useT();
    const locale = useLocale();
    const { canExport } = useAnalytics();
    const providersCsv = useCsvHref('providers');
    const waCsv = useCsvHref('whatsapp');
    const [dismissed, setDismissed] = React.useState(false);
    const k = data.kpis;
    const c = data.cycle;
    const runsOut = c.runs_out_at ? formatDate(c.runs_out_at, locale) : null;
    const shortOut = c.runs_out_at
        ? shortDay(c.runs_out_at.slice(0, 10), locale)
        : null;

    return (
        <div className="flex flex-col gap-4">
            {runsOut && !dismissed ? (
                <Alert
                    type="warning"
                    title={t('analytics.cost.warning_title', { date: runsOut })}
                    description={t('analytics.cost.warning_body', {
                        count: fmtCount(c.daily_avg, locale),
                    })}
                    action={
                        data.links.billing ? (
                            <a
                                href={data.links.billing}
                                className="hover:underline"
                            >
                                {t('analytics.cost.buy_topup')}
                            </a>
                        ) : undefined
                    }
                    onDismiss={() => setDismissed(true)}
                />
            ) : null}

            <KpiGrid
                items={[
                    {
                        kpi: k.replies,
                        label: t('analytics.kpi.replies'),
                        icon: <Sparkles />,
                        tone: 'ai',
                        comparison: c.quota
                            ? t('analytics.kpi.replies_cmp', {
                                  limit: fmtCount(c.quota, locale),
                              })
                            : t('analytics.kpi.replies_cmp_none'),
                    },
                    {
                        kpi: k.remaining,
                        label: t('analytics.kpi.remaining'),
                        icon: <Zap />,
                        comparison: shortOut
                            ? t('analytics.kpi.remaining_cmp', {
                                  date: shortOut,
                              })
                            : t('analytics.kpi.remaining_cmp_ok'),
                    },
                    {
                        kpi: k.cost_per_reply,
                        label: t('analytics.kpi.cost_per_reply'),
                        icon: <CreditCard />,
                        comparison: c.plan
                            ? t('analytics.kpi.cost_per_reply_cmp', {
                                  plan:
                                      c.plan.charAt(0).toUpperCase() +
                                      c.plan.slice(1),
                              })
                            : undefined,
                    },
                    {
                        kpi: k.meta_fees,
                        label: t('analytics.kpi.meta_fees'),
                        icon: <Globe />,
                        comparison: t('analytics.kpi.meta_fees_cmp'),
                    },
                ]}
            />

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <ChartCard
                    className="xl:col-span-2"
                    title={t('analytics.cost.forecast_title')}
                    description={t('analytics.cost.forecast_subtitle')}
                    legend={
                        <>
                            <LegendItem
                                color={C.ai}
                                label={t('analytics.cost.used')}
                            />
                            <LegendItem
                                color={C.previous}
                                dashed
                                label={t('analytics.cost.forecast')}
                            />
                            {c.quota ? (
                                <LegendItem
                                    color={C.danger}
                                    dashed
                                    label={t('analytics.cost.limit', {
                                        limit: fmtCount(
                                            c.quota + c.credits,
                                            locale,
                                        ),
                                    })}
                                />
                            ) : null}
                        </>
                    }
                >
                    <LineTrend
                        data={data.forecast}
                        xKey="date"
                        xFormat={(d) => shortDay(d, locale)}
                        yFormat={(v) => axisNumber(v, locale)}
                        tooltipTitle={(r) => shortDay(r.date, locale, true)}
                        references={
                            c.quota
                                ? [{ y: c.quota + c.credits, color: C.danger }]
                                : []
                        }
                        series={[
                            {
                                key: 'actual',
                                label: t('analytics.cost.used'),
                                color: C.ai,
                            },
                            {
                                key: 'projected',
                                label: t('analytics.cost.forecast'),
                                color: C.previous,
                                dashed: true,
                            },
                        ]}
                    />
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {data.topup ? (
                            <div className="flex flex-col items-start gap-2 rounded-md border border-default p-4">
                                <p className="text-label-lg text-primary">
                                    {t('analytics.cost.topup_title', {
                                        count: fmtCount(
                                            data.topup.credits,
                                            locale,
                                        ),
                                    })}
                                </p>
                                <p className="text-body-sm text-secondary">
                                    {t('analytics.cost.topup_body', {
                                        price: fmtMoney(
                                            data.topup.price_minor,
                                            locale,
                                        ),
                                    })}
                                </p>
                                {data.links.billing ? (
                                    <Button asChild size="sm">
                                        <a href={data.links.billing}>
                                            {t('analytics.cost.buy_topup')}
                                        </a>
                                    </Button>
                                ) : null}
                            </div>
                        ) : null}
                        {data.upgrade ? (
                            <div className="flex flex-col items-start gap-2 rounded-md border border-default p-4">
                                <p className="text-label-lg text-primary">
                                    {t('analytics.cost.upgrade_title')}
                                </p>
                                <p className="text-body-sm text-secondary">
                                    {t('analytics.cost.upgrade_body', {
                                        count: fmtCount(
                                            data.upgrade.replies,
                                            locale,
                                        ),
                                        price: fmtMoney(
                                            data.upgrade.price_minor,
                                            locale,
                                        ),
                                    })}
                                </p>
                                {data.links.plans ? (
                                    <Button
                                        asChild
                                        size="sm"
                                        variant="secondary"
                                    >
                                        <a href={data.links.plans}>
                                            {t('analytics.cost.compare_plans')}
                                        </a>
                                    </Button>
                                ) : null}
                            </div>
                        ) : null}
                    </div>
                </ChartCard>

                <ChartCard
                    title={t('analytics.cost.features_title')}
                    description={t('analytics.cost.features_subtitle', {
                        count: fmtCount(data.features.total, locale),
                    })}
                >
                    <div className="flex flex-col gap-4">
                        {data.features.rows.map((f) => (
                            <MeterRow
                                key={f.feature}
                                logo={
                                    <span className="text-secondary [&_svg]:size-4">
                                        {FEATURE_ICON[f.feature]}
                                    </span>
                                }
                                label={t(
                                    `analytics.cost.features.${f.feature}`,
                                )}
                                value={fmtCount(f.count, locale)}
                                sub={fmtPct(f.share, locale)}
                                share={f.share}
                                color={C.ai}
                            />
                        ))}
                    </div>
                    <p className="flex gap-2 rounded-md bg-subtle px-3 py-2.5 text-body-sm text-secondary">
                        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                        {t('analytics.cost.features_note')}
                    </p>
                </ChartCard>
            </div>

            <ChartCard
                title={t('analytics.cost.providers_title')}
                description={t('analytics.cost.providers_subtitle')}
                action={<CsvButton href={providersCsv} disabled={!canExport} />}
            >
                <TableContainer className="border-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {t('analytics.cost.col_provider')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.cost.col_calls')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.cost.col_tokens_in')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.cost.col_tokens_out')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.cost.col_cost')}
                                </TableHead>
                                <TableHead align="end">
                                    {t('analytics.cost.col_share')}
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {data.providers.map((p) => (
                                <TableRow key={p.provider}>
                                    <TableCell className="text-label-lg text-primary">
                                        {t(
                                            `analytics.cost.providers.${p.provider}`,
                                        )}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {fmtCount(p.calls, locale)}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {formatCompact(p.tokens_in, locale)}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {formatCompact(p.tokens_out, locale)}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {fmtMoney(p.cost_minor, locale)}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {fmtPct(p.share, locale)}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            </ChartCard>

            <ChartCard
                title={t('analytics.cost.wa_title')}
                description={t('analytics.cost.wa_subtitle')}
                action={
                    <div className="flex items-center gap-1">
                        <CsvButton href={waCsv} disabled={!canExport} />
                        <Button asChild variant="ghost" size="sm">
                            <a
                                href="https://business.facebook.com/billing_hub"
                                target="_blank"
                                rel="noreferrer"
                            >
                                <Globe />
                                {t('analytics.cost.meta_billing')}
                            </a>
                        </Button>
                    </div>
                }
            >
                {data.whatsapp.length === 0 ? (
                    <p className="rounded-md bg-subtle px-4 py-8 text-center text-body-sm text-secondary">
                        {t('analytics.cost.no_whatsapp')}
                    </p>
                ) : (
                    <TableContainer className="border-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>
                                        {t('analytics.cost.col_number')}
                                    </TableHead>
                                    <TableHead align="end">
                                        {t('analytics.cost.col_service')}
                                    </TableHead>
                                    <TableHead align="end">
                                        {t('analytics.cost.col_marketing')}
                                    </TableHead>
                                    <TableHead align="end">
                                        {t('analytics.cost.col_utility')}
                                    </TableHead>
                                    <TableHead align="end">
                                        {t('analytics.cost.col_fee')}
                                    </TableHead>
                                    <TableHead align="end">
                                        {t('analytics.cost.col_status')}
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {data.whatsapp.map((w) => (
                                    <TableRow key={w.channel_id}>
                                        <TableCell>
                                            <span className="flex items-center gap-2">
                                                <ChannelLogo
                                                    channel="whatsapp"
                                                    size={18}
                                                />
                                                <span className="flex flex-col">
                                                    <span className="text-label-lg text-primary">
                                                        {w.phone}
                                                    </span>
                                                    {w.name !== w.phone ? (
                                                        <span className="text-caption text-tertiary">
                                                            {w.name}
                                                        </span>
                                                    ) : null}
                                                </span>
                                            </span>
                                        </TableCell>
                                        <TableCell
                                            align="end"
                                            className="tabular"
                                        >
                                            {fmtCount(w.service, locale)}
                                        </TableCell>
                                        <TableCell
                                            align="end"
                                            className="tabular"
                                        >
                                            {fmtCount(w.marketing, locale)}
                                        </TableCell>
                                        <TableCell
                                            align="end"
                                            className="tabular"
                                        >
                                            {fmtCount(w.utility, locale)}
                                        </TableCell>
                                        <TableCell
                                            align="end"
                                            className="tabular"
                                        >
                                            {fmtMoney(w.fee_minor, locale)}
                                        </TableCell>
                                        <TableCell align="end">
                                            {w.status === 'active' ? (
                                                <Badge
                                                    tone="success"
                                                    size="sm"
                                                    icon={<CheckCircle2 />}
                                                >
                                                    {t(
                                                        'analytics.cost.wa_connected',
                                                    )}
                                                </Badge>
                                            ) : (
                                                <Badge
                                                    tone="danger"
                                                    size="sm"
                                                    icon={<XCircle />}
                                                >
                                                    {t(
                                                        'analytics.cost.wa_problem',
                                                    )}
                                                </Badge>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}
            </ChartCard>
        </div>
    );
}
