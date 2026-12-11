import { Head, Link } from '@inertiajs/react';
import { Alert } from '@/components/ui/alert';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import {
    PROVIDER_NAMES,
    bdtFromUsd,
    compact,
    date,
    num,
    pct,
    planName,
    usd,
} from '@/components/workspace/admin/format';
import type { DayPoint } from '@/components/workspace/admin/types';
import {
    BarChart,
    Panel,
    ShareRow,
    StatCard,
    setFilter,
} from '@/components/workspace/admin/ui';
import { show as tenantShow } from '@/routes/admin/tenants';

type Props = {
    days: number;
    fx_bdt_per_usd: number;
    totals: {
        cost_usd_micros: number;
        replies: number;
        tokens: number;
        calls: number;
        failures: number;
        prev_cost_usd_micros: number;
        prev_replies: number;
    };
    series: DayPoint[];
    baseline_usd_micros: number;
    today_usd_micros: number;
    by_provider: {
        provider: string;
        cost_usd_micros: number;
        calls: number;
        tokens: number;
    }[];
    by_model: {
        provider: string;
        model: string;
        cost_usd_micros: number;
        tokens: number;
    }[];
    tenants: {
        workspace_id: string;
        name: string;
        plan: string;
        cost_usd_micros: number;
        replies: number;
        tokens: number;
        providers: Record<string, number>;
    }[];
    anomaly: {
        workspace_id: string;
        name: string;
        today_usd_micros: number;
        baseline_usd_micros: number;
    } | null;
};

const change = (now: number, prev: number) =>
    prev > 0 ? ((now - prev) / prev) * 100 : null;

/**
 * Admin console · Usage & AI cost (Figma 36:28949). Revenue/margin columns belong to billing; this page shows
 * cost per tenant per provider. Single-series charts in one hue; anomalies are the only red mark.
 */
export default function AdminAiCost(props: Props) {
    const { totals, fx_bdt_per_usd: fx } = props;
    const costChange = change(
        totals.cost_usd_micros,
        totals.prev_cost_usd_micros,
    );
    const perReply = totals.replies
        ? totals.cost_usd_micros / totals.replies
        : 0;
    const providers = props.by_provider.map((p) => p.provider);
    const totalModel =
        props.by_model.reduce((s, m) => s + m.cost_usd_micros, 0) || 1;
    const todaySpike =
        props.baseline_usd_micros > 0 &&
        props.today_usd_micros > props.baseline_usd_micros * 2;

    return (
        <>
            <Head title="Usage & AI cost · Admin" />
            <PageHeader
                title="Usage & AI cost"
                description={`LLM spend across all tenants and providers · USD from the price table, BDT at ৳${num(fx)}/$`}
                actions={
                    <SegmentedControl
                        label="Range"
                        value={String(props.days)}
                        onValueChange={(v) =>
                            setFilter('days', v === '30' ? null : v)
                        }
                        options={[7, 30, 90].map((d) => ({
                            value: String(d),
                            label: `${d} days`,
                        }))}
                    />
                }
            />

            {props.anomaly ? (
                <Alert
                    type="error"
                    title={`Cost anomaly: ${props.anomaly.name} spent ${usd(props.anomaly.today_usd_micros)} today`}
                    description={`Their 7-day daily average is ${usd(props.anomaly.baseline_usd_micros)}. Check for a reply loop, a prompt-injection spam wave or a misconfigured model.`}
                    action={
                        <Link
                            href={tenantShow(props.anomaly.workspace_id).url}
                            className="text-label text-danger-text hover:underline"
                        >
                            Open tenant
                        </Link>
                    }
                />
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    label={`AI cost · ${props.days} days`}
                    value={bdtFromUsd(totals.cost_usd_micros, fx)}
                    sub={`${usd(totals.cost_usd_micros)}${costChange === null ? '' : ` · ${costChange >= 0 ? '+' : ''}${num(costChange, 1)}% vs previous`}`}
                    subTone={
                        costChange !== null && costChange > 20
                            ? 'danger'
                            : 'neutral'
                    }
                    spark={props.series.map((d) => d.ai_cost_usd_micros)}
                    sparkTone="ai"
                />
                <StatCard
                    label="AI replies"
                    value={num(totals.replies)}
                    sub={`${num(totals.prev_replies)} in the previous period`}
                    spark={props.series.map((d) => d.ai_replies)}
                />
                <StatCard
                    label="Cost per reply"
                    value={bdtFromUsd(perReply, fx)}
                    sub={`${usd(perReply)} · ${compact(totals.tokens)} tokens`}
                />
                <StatCard
                    label="LLM calls / failures"
                    value={`${num(totals.calls)} / ${num(totals.failures)}`}
                    sub={`${pct(totals.calls ? (totals.failures / totals.calls) * 100 : 0)} failure rate`}
                    subTone={totals.failures ? 'warning' : 'neutral'}
                />
            </div>

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_364px]">
                <Panel
                    title="Daily AI cost"
                    description={`Dashed line: twice the 7-day average (${usd(props.baseline_usd_micros * 2)})${todaySpike ? ' · today is above it' : ''}`}
                >
                    <BarChart
                        ariaLabel="Daily AI cost"
                        height={220}
                        threshold={
                            props.baseline_usd_micros > 0
                                ? props.baseline_usd_micros * 2
                                : undefined
                        }
                        highlightLast={todaySpike}
                        format={(v) => `${usd(v)} · ${bdtFromUsd(v, fx)}`}
                        data={props.series.map((d) => ({
                            key: d.day,
                            label: date(d.day, false),
                            value: d.ai_cost_usd_micros,
                        }))}
                    />
                </Panel>
                <Panel title="By model" description="Share of AI cost">
                    {props.by_model.length ? (
                        props.by_model.map((m) => (
                            <ShareRow
                                key={`${m.provider}-${m.model}`}
                                mono
                                label={m.model}
                                value={`${usd(m.cost_usd_micros)} · ${pct((m.cost_usd_micros / totalModel) * 100, 0)}`}
                                share={(m.cost_usd_micros / totalModel) * 100}
                            />
                        ))
                    ) : (
                        <p className="text-body-sm text-secondary">
                            No AI usage in this range.
                        </p>
                    )}
                </Panel>
            </div>

            <Panel
                title="Top spenders per tenant and provider"
                description={`Top ${num(props.tenants.length)} tenants by AI cost · ${props.days} days`}
            >
                {props.tenants.length ? (
                    <TableContainer>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Tenant</TableHead>
                                    <TableHead align="end">
                                        AI replies
                                    </TableHead>
                                    {providers.map((p) => (
                                        <TableHead key={p} align="end">
                                            {PROVIDER_NAMES[p] ?? p}
                                        </TableHead>
                                    ))}
                                    <TableHead align="end">
                                        Total (USD)
                                    </TableHead>
                                    <TableHead align="end">
                                        Total (BDT)
                                    </TableHead>
                                    <TableHead align="end">Per reply</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {props.tenants.map((t) => (
                                    <TableRow key={t.workspace_id}>
                                        <TableCell>
                                            <Link
                                                href={
                                                    tenantShow(t.workspace_id)
                                                        .url
                                                }
                                                className="flex min-w-0 flex-col hover:text-link"
                                            >
                                                <span className="truncate text-label text-primary">
                                                    {t.name}
                                                </span>
                                                <span className="text-caption text-secondary">
                                                    {planName(t.plan)}
                                                </span>
                                            </Link>
                                        </TableCell>
                                        <TableCell
                                            align="end"
                                            className="tabular"
                                        >
                                            {num(t.replies)}
                                        </TableCell>
                                        {providers.map((p) => (
                                            <TableCell
                                                key={p}
                                                align="end"
                                                className="text-secondary tabular"
                                            >
                                                {t.providers[p]
                                                    ? usd(t.providers[p])
                                                    : '—'}
                                            </TableCell>
                                        ))}
                                        <TableCell
                                            align="end"
                                            className="tabular"
                                        >
                                            {usd(t.cost_usd_micros)}
                                        </TableCell>
                                        <TableCell
                                            align="end"
                                            className="tabular"
                                        >
                                            {bdtFromUsd(t.cost_usd_micros, fx)}
                                        </TableCell>
                                        <TableCell
                                            align="end"
                                            className="text-secondary tabular"
                                        >
                                            {t.replies
                                                ? bdtFromUsd(
                                                      t.cost_usd_micros /
                                                          t.replies,
                                                      fx,
                                                  )
                                                : '—'}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                ) : (
                    <p className="text-body-sm text-secondary">
                        No AI usage in this range.
                    </p>
                )}
            </Panel>
        </>
    );
}
