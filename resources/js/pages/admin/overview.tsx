import { Head, Link } from '@inertiajs/react';
import {
    AlertTriangle,
    Building2,
    MessageCircle,
    Radio,
    Sparkles,
    UserPlus,
    Webhook,
    XCircle,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { KpiCard } from '@/components/ui/kpi-card';
import { PageHeader } from '@/components/ui/page-header';
import {
    bdtFromUsd,
    date,
    num,
    planName,
    relative,
    usd,
} from '@/components/workspace/admin/format';
import type {
    AuditEvent,
    DayPoint,
    Health,
} from '@/components/workspace/admin/types';
import { BarChart, HealthChip, Panel } from '@/components/workspace/admin/ui';
import { index as audit } from '@/routes/admin/audit';
import { index as channels } from '@/routes/admin/channels';
import { index as delivery } from '@/routes/admin/delivery';
import { index as aiCost } from '@/routes/admin/ai-cost';
import { show as tenantShow } from '@/routes/admin/tenants';
import { index as webhooks } from '@/routes/admin/webhooks';

type Props = {
    kpis: {
        tenants_total: number;
        tenants_active: number;
        tenants_new_month: number;
        signups_today: number;
        signups_7d: number;
        signups_30d: number;
        messages_24h: number;
        messages_change_pct: number | null;
        ai_cost_today_usd_micros: number;
        ai_cost_yesterday_usd_micros: number;
        active_channels: number;
        broken_channels: number;
        broken_channels_change: number;
        webhook_failed_24h: number;
        delivery_failed_24h: number;
    };
    series: DayPoint[];
    top_spend_today: {
        workspace_id: string;
        name: string;
        plan: string;
        cost_usd_micros: number;
        replies: number;
    }[];
    system: { key: string; label: string; value: string; health: Health }[];
    recent_activity: AuditEvent[];
    fx_bdt_per_usd: number;
};

/** Admin console · Overview (Figma 33:14414). MRR/trial KPIs belong to the billing module. */
export default function AdminOverview({
    kpis,
    series,
    top_spend_today,
    system,
    recent_activity,
    fx_bdt_per_usd,
}: Props) {
    const costDelta =
        kpis.ai_cost_yesterday_usd_micros > 0
            ? ((kpis.ai_cost_today_usd_micros -
                  kpis.ai_cost_yesterday_usd_micros) /
                  kpis.ai_cost_yesterday_usd_micros) *
              100
            : null;
    const failures = kpis.webhook_failed_24h + kpis.delivery_failed_24h;
    const now = new Date();

    return (
        <>
            <Head title="Overview · Admin" />
            <PageHeader
                title="Overview"
                description={`Platform health at a glance · ${date(now.toISOString())}, ${now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dhaka' })} BST`}
            />

            {kpis.broken_channels > 0 || failures > 0 ? (
                <Alert
                    type="warning"
                    title={`${num(kpis.broken_channels)} broken channel connections · ${num(failures)} failures in the last 24 h`}
                    description={`${num(kpis.webhook_failed_24h)} webhook events in the dead-letter queue, ${num(kpis.delivery_failed_24h)} failed outbound sends. Owners of broken channels must reconnect.`}
                    action={
                        <Link
                            href={channels().url}
                            className="text-label text-warning-text hover:underline"
                        >
                            Open channel health
                        </Link>
                    }
                />
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <KpiCard
                    label="Active tenants"
                    value={num(kpis.tenants_active)}
                    icon={<Building2 />}
                    trend={kpis.tenants_new_month > 0 ? 'up' : 'neutral'}
                    delta={`+${num(kpis.tenants_new_month)}`}
                    comparison={`new this month · ${num(kpis.tenants_total)} total`}
                />
                <KpiCard
                    label="Messages / day"
                    value={num(kpis.messages_24h)}
                    icon={<MessageCircle />}
                    trend={
                        kpis.messages_change_pct === null
                            ? 'neutral'
                            : kpis.messages_change_pct >= 0
                              ? 'up'
                              : 'down'
                    }
                    delta={
                        kpis.messages_change_pct === null
                            ? '—'
                            : `${kpis.messages_change_pct >= 0 ? '+' : ''}${num(kpis.messages_change_pct, 1)}%`
                    }
                    comparison="vs 7-day avg"
                />
                <KpiCard
                    label="AI cost today"
                    value={`${usd(kpis.ai_cost_today_usd_micros)} · ${bdtFromUsd(kpis.ai_cost_today_usd_micros, fx_bdt_per_usd)}`}
                    icon={<Sparkles />}
                    iconTone="ai"
                    lowerIsBetter
                    trend={
                        costDelta === null
                            ? 'neutral'
                            : costDelta >= 0
                              ? 'up'
                              : 'down'
                    }
                    delta={
                        costDelta === null
                            ? '—'
                            : `${costDelta >= 0 ? '+' : ''}${num(costDelta, 1)}%`
                    }
                    comparison="vs yesterday"
                />
                <KpiCard
                    label="Active channels"
                    value={num(kpis.active_channels)}
                    icon={<Radio />}
                    comparison="Messenger · Instagram · WhatsApp"
                />
                <KpiCard
                    label="Signups · today / 7d / 30d"
                    value={`${num(kpis.signups_today)} / ${num(kpis.signups_7d)} / ${num(kpis.signups_30d)}`}
                    icon={<UserPlus />}
                    comparison="new workspaces"
                />
                <KpiCard
                    label="Webhook failures (24h)"
                    value={num(kpis.webhook_failed_24h)}
                    icon={<Webhook />}
                    iconTone={kpis.webhook_failed_24h ? 'danger' : 'success'}
                    comparison="in the dead-letter queue"
                />
                <KpiCard
                    label="Delivery failures (24h)"
                    value={num(kpis.delivery_failed_24h)}
                    icon={<XCircle />}
                    iconTone={kpis.delivery_failed_24h ? 'danger' : 'success'}
                    comparison="failed outbound sends"
                />
                <KpiCard
                    label="Channel disconnects"
                    value={num(kpis.broken_channels)}
                    icon={<AlertTriangle />}
                    iconTone="danger"
                    lowerIsBetter
                    trend={
                        kpis.broken_channels_change === 0
                            ? 'neutral'
                            : kpis.broken_channels_change > 0
                              ? 'up'
                              : 'down'
                    }
                    delta={`${kpis.broken_channels_change > 0 ? '+' : ''}${num(kpis.broken_channels_change)}`}
                    comparison="vs yesterday"
                />
            </div>

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_364px]">
                <Panel
                    title="Messages per day"
                    description="All tenants, inbound + outbound · last 30 days"
                >
                    <BarChart
                        ariaLabel="Messages per day, last 30 days"
                        tone="brand"
                        height={200}
                        data={series.map((d) => ({
                            key: d.day,
                            label: date(d.day, false),
                            value: d.messages,
                        }))}
                    />
                </Panel>
                <Panel title="Failures (24h)" description="Where to look first">
                    <ul className="flex flex-col divide-y divide-subtle">
                        {[
                            {
                                label: 'Broken channel connections',
                                value: kpis.broken_channels,
                                href: channels().url,
                            },
                            {
                                label: 'Webhook dead letters',
                                value: kpis.webhook_failed_24h,
                                href: webhooks().url,
                            },
                            {
                                label: 'Failed outbound sends',
                                value: kpis.delivery_failed_24h,
                                href: delivery().url,
                            },
                        ].map((row) => (
                            <li key={row.label}>
                                <Link
                                    href={row.href}
                                    className="flex items-center justify-between gap-3 py-3 text-body-sm text-primary hover:text-link"
                                >
                                    {row.label}
                                    <Badge
                                        tone={row.value ? 'danger' : 'success'}
                                        size="sm"
                                    >
                                        {num(row.value)}
                                    </Badge>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </Panel>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
                <Panel
                    title="Recent admin activity"
                    action={
                        <Link
                            href={audit().url}
                            className="text-label text-link hover:underline"
                        >
                            View all
                        </Link>
                    }
                >
                    {recent_activity.length ? (
                        <ul className="flex flex-col divide-y divide-subtle">
                            {recent_activity.map((e) => (
                                <li
                                    key={e.id}
                                    className="flex items-start justify-between gap-3 py-3"
                                >
                                    <span className="flex min-w-0 flex-col gap-0.5">
                                        <span className="truncate font-mono-id text-label text-primary">
                                            {e.action}
                                        </span>
                                        <span className="truncate text-caption text-secondary">
                                            {e.actor?.name ?? 'System'}
                                            {e.workspace
                                                ? ` · ${e.workspace.name}`
                                                : ''}
                                        </span>
                                    </span>
                                    <span className="shrink-0 text-caption text-secondary">
                                        {relative(e.created_at)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-body-sm text-secondary">
                            No admin actions yet.
                        </p>
                    )}
                </Panel>
                <Panel title="System status">
                    <ul className="flex flex-col gap-3">
                        {system.map((s) => (
                            <li
                                key={s.key}
                                className="flex items-center justify-between gap-3"
                            >
                                <span className="text-body-sm text-primary">
                                    {s.label}
                                </span>
                                <span className="flex items-center gap-3">
                                    <span className="font-mono-id text-caption text-secondary">
                                        {s.value}
                                    </span>
                                    <HealthChip health={s.health} />
                                </span>
                            </li>
                        ))}
                    </ul>
                </Panel>
                <Panel
                    title="Top AI spend today"
                    description="Cost per tenant (all providers)"
                    action={
                        <Link
                            href={aiCost().url}
                            className="text-label text-link hover:underline"
                        >
                            Usage
                        </Link>
                    }
                >
                    {top_spend_today.length ? (
                        <ul className="flex flex-col gap-3">
                            {top_spend_today.map((t) => (
                                <li
                                    key={t.workspace_id}
                                    className="flex items-center justify-between gap-3"
                                >
                                    <Link
                                        href={tenantShow(t.workspace_id).url}
                                        className="flex min-w-0 flex-col hover:text-link"
                                    >
                                        <span className="truncate text-label text-primary">
                                            {t.name}
                                        </span>
                                        <span className="text-caption text-secondary">
                                            {planName(t.plan)} ·{' '}
                                            {num(t.replies)} replies
                                        </span>
                                    </Link>
                                    <span className="shrink-0 text-label text-primary tabular">
                                        {bdtFromUsd(
                                            t.cost_usd_micros,
                                            fx_bdt_per_usd,
                                        )}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-body-sm text-secondary">
                            No AI usage today.
                        </p>
                    )}
                </Panel>
            </div>
        </>
    );
}

AdminOverview.layout = { breadcrumbs: [] };
