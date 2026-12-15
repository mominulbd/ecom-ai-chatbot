import { Head, router } from '@inertiajs/react';
import { Eye, MoreHorizontal, PauseCircle, PlayCircle } from 'lucide-react';
import * as React from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChannelIcon } from '@/components/ui/channel-icon';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { IconButton } from '@/components/ui/icon-button';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TenantChannelCards } from '@/components/workspace/admin/channel-actions';
import {
    ImpersonateDialog,
    ReasonDialog,
} from '@/components/workspace/admin/dialogs';
import { useAdminAccess } from '@/hooks/use-admin-access';
import {
    CHANNEL_NAMES,
    PROVIDER_NAMES,
    bdtFromUsd,
    clock,
    compact,
    date,
    num,
    pct,
    planName,
    relative,
    usd,
} from '@/components/workspace/admin/format';
import type {
    AuditEvent,
    ChannelHealthItem,
    DayPoint,
    ImpersonationItem,
    Member,
    Tenant,
} from '@/components/workspace/admin/types';
import {
    BarChart,
    HealthChip,
    KeyValue,
    Panel,
    ShareRow,
    TenantStatusBadge,
} from '@/components/workspace/admin/ui';
import {
    index as tenantsIndex,
    show as tenantShow,
    suspend,
    unsuspend,
} from '@/routes/admin/tenants';

/**
 * Billing slot (owned by the billing module): `@/components/billing/admin-subscription-card`. Resolved at
 * build time with import.meta.glob so this page compiles and falls back to a read-only plan card when the
 * module is not there.
 */
type BillingCard = React.ComponentType<{ tenant: Tenant; workspaceId: string }>;
const billingModules = import.meta.glob<Record<string, unknown>>(
    '@/components/billing/admin-subscription-card.tsx',
    { eager: true },
);
const billingModule = Object.values(billingModules)[0];
const AdminSubscriptionCard = (billingModule?.default ??
    billingModule?.AdminSubscriptionCard) as BillingCard | undefined;

type Props = {
    tab: 'overview' | 'members' | 'channels' | 'usage' | 'audit';
    tenant: Tenant;
    owner: {
        id: string;
        name: string;
        email: string;
        locale: string;
        two_factor: boolean;
        last_login_at: string | null;
    } | null;
    members: Member[];
    members_2fa: number;
    channels: ChannelHealthItem[];
    usage: {
        ai_replies: number;
        members: number;
        channels: number;
        products: number;
        knowledge: number;
        orders_30d: number;
        conversations_30d: number;
    };
    series: DayPoint[];
    replies_30d: { ai: number; human: number; handoffs: number };
    ai_cost: {
        by_model: {
            provider: string;
            model: string;
            cost_usd_micros: number;
            tokens: number;
            replies: number;
        }[];
        total_usd_micros: number;
        tokens: number;
    };
    fx_bdt_per_usd: number;
    overrides: {
        key: string | null;
        enabled: boolean;
        reason: string | null;
    }[];
    activity: AuditEvent[];
    impersonations: ImpersonationItem[];
    active_impersonation: boolean;
};

/** Admin console · Tenant detail (Figma 33:76165, Suspended 33:94975, Members 33:95590, Channels 33:96475, Usage 34:108606). */
export default function AdminTenantShow(props: Props) {
    const { tab, tenant } = props;
    const [impersonate, setImpersonate] = React.useState(false);
    const [statusDialog, setStatusDialog] = React.useState(false);
    const suspended = tenant.status === 'suspended';
    const access = useAdminAccess();
    const canSuspend = access.canEdit('tenants');
    const canImpersonate = access.canEdit('impersonation');

    return (
        <>
            <Head title={`${tenant.name} · Admin`} />

            <header className="flex flex-col gap-4 rounded-lg border border-default bg-surface p-5 shadow-xs sm:flex-row sm:items-center">
                <Avatar name={tenant.name} src={tenant.logo_url} size="xl" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-h2 text-primary">{tenant.name}</h1>
                        <TenantStatusBadge status={tenant.status} />
                        <Badge tone="brand" size="sm">
                            {planName(tenant.plan)}
                        </Badge>
                        <HealthChip health={tenant.health ?? 'unknown'} />
                    </div>
                    <p className="flex flex-wrap gap-x-4 gap-y-1 text-body-sm text-secondary">
                        <span className="font-mono-id">{tenant.slug}</span>
                        <span>
                            Owner: {props.owner?.name ?? '—'}
                            {tenant.phone ? ` · ${tenant.phone}` : ''}
                        </span>
                        <span>Created {date(tenant.created_at)}</span>
                    </p>
                    {suspended && tenant.suspended_reason ? (
                        <p className="text-body-sm text-danger-text">
                            Suspended: {tenant.suspended_reason}
                        </p>
                    ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {suspended && canSuspend ? (
                        <Button
                            variant="secondary"
                            leadingIcon={<PlayCircle />}
                            onClick={() => setStatusDialog(true)}
                        >
                            Unsuspend
                        </Button>
                    ) : null}
                    {canImpersonate ? (
                        <Button
                            leadingIcon={<Eye />}
                            onClick={() => setImpersonate(true)}
                        >
                            Impersonate
                        </Button>
                    ) : null}
                    {canSuspend ? (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <IconButton
                                    variant="secondary"
                                    label="More actions"
                                    icon={<MoreHorizontal />}
                                />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {suspended ? (
                                    <DropdownMenuItem
                                        onSelect={() => setStatusDialog(true)}
                                    >
                                        <PlayCircle /> Unsuspend workspace…
                                    </DropdownMenuItem>
                                ) : (
                                    <DropdownMenuItem
                                        variant="destructive"
                                        onSelect={() => setStatusDialog(true)}
                                    >
                                        <PauseCircle /> Suspend workspace…
                                    </DropdownMenuItem>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    ) : null}
                </div>
            </header>

            <Tabs
                value={tab}
                onValueChange={(v) =>
                    router.get(
                        tenantShow(tenant.id, {
                            query: v === 'overview' ? {} : { tab: v },
                        }).url,
                        {},
                        { preserveScroll: true, preserveState: true },
                    )
                }
            >
                <TabsList>
                    <TabsTrigger value="overview">Overview</TabsTrigger>
                    <TabsTrigger
                        value="members"
                        count={num(props.members.length)}
                    >
                        Members
                    </TabsTrigger>
                    <TabsTrigger
                        value="channels"
                        count={num(props.channels.length)}
                    >
                        Channels
                    </TabsTrigger>
                    <TabsTrigger value="usage">Usage &amp; AI cost</TabsTrigger>
                    <TabsTrigger value="audit">Audit log</TabsTrigger>
                </TabsList>
            </Tabs>

            {tab === 'overview' ? <OverviewTab {...props} /> : null}
            {tab === 'members' ? <MembersTab {...props} /> : null}
            {tab === 'channels' ? (
                <TenantChannelCards channels={props.channels} />
            ) : null}
            {tab === 'usage' ? <UsageTab {...props} /> : null}
            {tab === 'audit' ? (
                <AuditPanel events={props.activity} full />
            ) : null}

            <ImpersonateDialog
                open={impersonate}
                onOpenChange={setImpersonate}
                tenant={tenant}
            />
            <ReasonDialog
                open={statusDialog}
                onOpenChange={setStatusDialog}
                title={
                    suspended
                        ? `Unsuspend ${tenant.name}?`
                        : `Suspend ${tenant.name}?`
                }
                description={
                    suspended
                        ? 'Members regain access immediately. The reason is written to the tenant audit log.'
                        : 'Members lose access (403 WORKSPACE_SUSPENDED) and AI replies stop until the workspace is unsuspended. The reason is written to the tenant audit log.'
                }
                confirmLabel={suspended ? 'Unsuspend' : 'Suspend workspace'}
                danger={!suspended}
                action={suspended ? unsuspend(tenant.id) : suspend(tenant.id)}
            />
        </>
    );
}

AdminTenantShow.layout = (props: Props) => ({
    breadcrumbs: [
        { label: 'Tenants', href: tenantsIndex().url },
        { label: props.tenant.name },
    ],
});

function OverviewTab(props: Props) {
    const { usage, tenant, owner } = props;
    const aiShare =
        props.replies_30d.ai + props.replies_30d.human > 0
            ? (props.replies_30d.ai /
                  (props.replies_30d.ai + props.replies_30d.human)) *
              100
            : null;

    return (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_364px]">
            <div className="flex min-w-0 flex-col gap-4">
                <Panel
                    title="Usage (last 30 days)"
                    description="Plan limits and quotas live in the billing module"
                >
                    <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
                        {[
                            ['AI replies', usage.ai_replies],
                            ['Knowledge files / Q&A', usage.knowledge],
                            ['Team seats', usage.members],
                            ['Channels', usage.channels],
                            ['Products', usage.products],
                            ['Orders (30d)', usage.orders_30d],
                        ].map(([label, value]) => (
                            <div
                                key={label}
                                className="flex items-center justify-between gap-3 border-b border-subtle pb-3"
                            >
                                <span className="text-label text-primary">
                                    {label}
                                </span>
                                <span className="text-label text-secondary tabular">
                                    {num(Number(value))}
                                </span>
                            </div>
                        ))}
                    </div>
                </Panel>

                <Panel
                    title="AI replies (30 days)"
                    action={
                        <span className="text-caption text-secondary">
                            AI share {pct(aiShare)} · handoffs{' '}
                            {num(props.replies_30d.handoffs)}
                        </span>
                    }
                >
                    <BarChart
                        ariaLabel="AI replies per day, last 30 days"
                        height={140}
                        data={props.series.map((d) => ({
                            key: d.day,
                            label: date(d.day, false),
                            value: d.ai_replies,
                        }))}
                    />
                </Panel>

                <ChannelsPanel channels={props.channels} compact />
                <AuditPanel events={props.activity} />
            </div>

            <div className="flex min-w-0 flex-col gap-4">
                <Panel title="Owner & account">
                    <KeyValue
                        items={[
                            { label: 'Owner', value: owner?.name ?? '—' },
                            {
                                label: 'Phone',
                                value: (
                                    <span className="font-mono-id">
                                        {tenant.phone ?? '—'}
                                    </span>
                                ),
                            },
                            { label: 'Email', value: owner?.email ?? '—' },
                            {
                                label: 'Business',
                                value: tenant.business_type ?? '—',
                            },
                            {
                                label: '2FA',
                                value: `${owner?.two_factor ? 'Enabled' : 'Off'} (owner, ${num(props.members_2fa)} of ${num(props.members.length)} members)`,
                            },
                            {
                                label: 'Language',
                                value:
                                    tenant.default_locale === 'bn'
                                        ? 'Bangla'
                                        : 'English',
                            },
                            {
                                label: 'Last login',
                                value: relative(owner?.last_login_at),
                            },
                        ]}
                    />
                </Panel>

                {AdminSubscriptionCard ? (
                    <AdminSubscriptionCard
                        tenant={tenant}
                        workspaceId={tenant.id}
                    />
                ) : (
                    <Panel
                        title="Subscription"
                        description="Read-only · plan changes live in billing"
                    >
                        <KeyValue
                            items={[
                                { label: 'Plan', value: planName(tenant.plan) },
                                {
                                    label: 'Status',
                                    value: (
                                        <TenantStatusBadge
                                            status={tenant.status}
                                        />
                                    ),
                                },
                                {
                                    label: 'Onboarded',
                                    value: date(tenant.onboarded_at),
                                },
                            ]}
                        />
                    </Panel>
                )}

                <Panel title="AI cost (30 days)">
                    <div className="flex items-end gap-6">
                        <div className="flex flex-col">
                            <span className="text-caption text-secondary">
                                AI cost
                            </span>
                            <span className="text-h3 text-primary tabular">
                                {bdtFromUsd(
                                    props.ai_cost.total_usd_micros,
                                    props.fx_bdt_per_usd,
                                )}
                            </span>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-caption text-secondary">
                                USD
                            </span>
                            <span className="text-h3 text-primary tabular">
                                {usd(props.ai_cost.total_usd_micros)}
                            </span>
                        </div>
                    </div>
                    <p className="text-caption text-secondary">
                        {props.ai_cost.by_model
                            .slice(0, 3)
                            .map(
                                (m) =>
                                    `${m.model} ${pct(props.ai_cost.total_usd_micros ? (m.cost_usd_micros / props.ai_cost.total_usd_micros) * 100 : 0, 0)}`,
                            )
                            .join(' · ')}
                        {props.ai_cost.tokens
                            ? ` · ${compact(props.ai_cost.tokens)} tokens`
                            : ''}
                    </p>
                </Panel>

                <Panel title="Flags & overrides">
                    {props.overrides.length ? (
                        <div className="flex flex-wrap gap-2">
                            {props.overrides.map((o) => (
                                <Badge
                                    key={o.key}
                                    tone={o.enabled ? 'info' : 'neutral'}
                                    size="sm"
                                >
                                    {o.key}: {o.enabled ? 'on' : 'off'}
                                </Badge>
                            ))}
                        </div>
                    ) : (
                        <p className="text-body-sm text-secondary">
                            No per-tenant overrides.
                        </p>
                    )}
                </Panel>
            </div>
        </div>
    );
}

function MembersTab({ members }: Props) {
    return (
        <TableContainer>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Member</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Availability</TableHead>
                        <TableHead>Joined</TableHead>
                        <TableHead>Last active</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {members.map((m) => (
                        <TableRow key={m.id}>
                            <TableCell>
                                <span className="flex items-center gap-3">
                                    <Avatar
                                        name={m.name}
                                        src={m.avatar_url}
                                        size="sm"
                                    />
                                    <span className="flex min-w-0 flex-col">
                                        <span className="truncate text-label text-primary">
                                            {m.name}
                                        </span>
                                        <span className="truncate text-caption text-secondary">
                                            {m.email}
                                        </span>
                                    </span>
                                </span>
                            </TableCell>
                            <TableCell>
                                <Badge
                                    tone={
                                        m.role === 'owner' ? 'brand' : 'neutral'
                                    }
                                    size="sm"
                                >
                                    {m.role.charAt(0).toUpperCase() +
                                        m.role.slice(1)}
                                </Badge>
                            </TableCell>
                            <TableCell className="text-secondary capitalize">
                                {m.availability}
                            </TableCell>
                            <TableCell className="text-secondary">
                                {date(m.joined_at)}
                            </TableCell>
                            <TableCell className="text-secondary">
                                {relative(m.last_active_at)}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

function ChannelsPanel({
    channels,
    compact: small = false,
}: {
    channels: ChannelHealthItem[];
    compact?: boolean;
}) {
    return (
        <Panel title="Channels">
            {channels.length === 0 ? (
                <EmptyState
                    size="sm"
                    title="No channels connected"
                    description="The tenant has not connected a Page, Instagram or WhatsApp number yet."
                />
            ) : (
                <ul className="flex flex-col divide-y divide-subtle">
                    {channels.map((c) => (
                        <li key={c.id} className="flex items-center gap-3 py-3">
                            <ChannelIcon
                                channel={
                                    c.type === 'fb_comments'
                                        ? 'facebook'
                                        : c.type
                                }
                                size={20}
                            />
                            <span className="flex min-w-0 flex-1 flex-col">
                                <span className="truncate text-label text-primary">
                                    {c.name}
                                </span>
                                <span className="truncate text-caption text-secondary">
                                    {CHANNEL_NAMES[c.type] ?? c.type}{' '}
                                    <span className="font-mono-id">
                                        {c.external_id}
                                    </span>
                                    {' · last event '}
                                    {relative(c.last_event_at)}
                                    {c.webhook_subscribed
                                        ? ' · webhook subscribed'
                                        : ' · webhook NOT subscribed'}
                                    {!small && c.last_error
                                        ? ` · ${c.last_error}`
                                        : ''}
                                </span>
                            </span>
                            <HealthChip health={c.health} />
                        </li>
                    ))}
                </ul>
            )}
        </Panel>
    );
}

function UsageTab(props: Props) {
    const total = props.ai_cost.total_usd_micros || 1;

    return (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_364px]">
            <Panel
                title="Daily AI cost (30 days)"
                description={`USD from the price table, shown in BDT at ৳${props.fx_bdt_per_usd}/$`}
            >
                <BarChart
                    ariaLabel="Daily AI cost, last 30 days"
                    height={200}
                    format={(v) =>
                        `${usd(v)} · ${bdtFromUsd(v, props.fx_bdt_per_usd)}`
                    }
                    data={props.series.map((d) => ({
                        key: d.day,
                        label: date(d.day, false),
                        value: d.ai_cost_usd_micros,
                    }))}
                />
            </Panel>
            <Panel title="By model (30d)">
                {props.ai_cost.by_model.length ? (
                    props.ai_cost.by_model.map((m) => (
                        <ShareRow
                            key={`${m.provider}-${m.model}`}
                            mono
                            label={m.model}
                            value={`${PROVIDER_NAMES[m.provider] ?? m.provider} · ${usd(m.cost_usd_micros)} · ${pct((m.cost_usd_micros / total) * 100, 0)}`}
                            share={(m.cost_usd_micros / total) * 100}
                        />
                    ))
                ) : (
                    <p className="text-body-sm text-secondary">
                        No AI usage in the last 30 days.
                    </p>
                )}
            </Panel>
        </div>
    );
}

function AuditPanel({
    events,
    full = false,
}: {
    events: AuditEvent[];
    full?: boolean;
}) {
    return (
        <Panel title={full ? 'Audit log' : 'Recent activity'}>
            {events.length === 0 ? (
                <p className="text-body-sm text-secondary">No activity yet.</p>
            ) : (
                <ul className="flex flex-col divide-y divide-subtle">
                    {events.map((e) => (
                        <li
                            key={e.id}
                            className="flex items-start justify-between gap-3 py-3"
                        >
                            <span className="flex min-w-0 flex-col gap-0.5">
                                <span className="font-mono-id text-label text-primary">
                                    {e.action}
                                </span>
                                <span className="text-caption text-secondary">
                                    {e.actor?.name ?? 'System'}
                                    {e.actor_type === 'platform_admin'
                                        ? ' (support)'
                                        : ''}
                                    {e.reason ? ` · ${e.reason}` : ''}
                                </span>
                            </span>
                            <span className="shrink-0 text-caption text-secondary tabular">
                                {full
                                    ? `${date(e.created_at, false)} ${clock(e.created_at)}`
                                    : relative(e.created_at)}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </Panel>
    );
}
