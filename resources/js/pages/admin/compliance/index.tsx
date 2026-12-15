import { Head, Link, router } from '@inertiajs/react';
import {
    CheckCircle2,
    Circle,
    CircleX,
    CloudDownload,
    Clock,
    RotateCcw,
    Shield,
    ShieldCheck,
    Trash2,
    X,
} from 'lucide-react';
import * as React from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChannelIcon } from '@/components/ui/channel-icon';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput } from '@/components/ui/search-input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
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
import { ReasonDialog } from '@/components/workspace/admin/dialogs';
import {
    CHANNEL_NAMES,
    clock,
    date,
    num,
    planName,
} from '@/components/workspace/admin/format';
import type { Paginated } from '@/components/workspace/admin/types';
import {
    KeyValue,
    PageLinks,
    Panel,
    StatCard,
    setFilter,
} from '@/components/workspace/admin/ui';
import { cn } from '@/lib/utils';
import { exportMethod, rerun, resolve } from '@/routes/admin/compliance';
import { show as tenantShow } from '@/routes/admin/tenants';

type Status = 'received' | 'processing' | 'completed' | 'failed';
type Source = 'meta_callback' | 'meta_deauthorize' | 'tenant_request';
type Tab = 'open' | 'failed' | 'completed' | 'all' | 'workspaces';

type TimelineStep = {
    at: string;
    event: string;
    note?: string;
    actor?: string;
};

type DeletionRequest = {
    id: string;
    ref: string;
    source: Source;
    provider_user_id: string | null;
    confirmation_code: string;
    status_url: string;
    status: Status;
    open: boolean;
    overdue: boolean;
    error: string | null;
    attempts: number;
    deleted: { channels: number; identities: number };
    timeline: TimelineStep[];
    workspace?: { id: string; name: string } | null;
    channel?: { id: string; type: string; name: string } | null;
    resolution: { reason: string | null; by: string | null; at: string } | null;
    created_at: string;
    due_at: string;
    completed_at: string | null;
};

type WorkspaceDeletion = {
    id: string;
    name: string;
    slug: string;
    plan: string;
    owner: { name: string | null; email: string } | null;
    deleted_at: string;
    purge_at: string;
    days_left: number;
};

type Props = {
    filters: {
        status: Tab;
        type: Source | null;
        range: '7' | '30' | '90' | 'all';
        q: string | null;
    };
    kpis: {
        open: number;
        due_this_week: number;
        failed: number;
        median_completion_sec: number | null;
        callbacks_30d: number;
        callbacks_failed_30d: number;
        overdue: number;
        sla_days: number;
        series: {
            received: number[];
            completed: number[];
            callbacks: number[];
            failed: number[];
        };
    };
    counts: Record<Tab, number>;
    requests: Paginated<DeletionRequest> | null;
    selected: DeletionRequest | null;
    workspace_deletions: {
        data: WorkspaceDeletion[];
        meta: Paginated<WorkspaceDeletion>['meta'];
    } | null;
    recovery_days: number;
};

const SOURCE: Record<
    Source,
    { type: string; tone: BadgeTone; source: string; via: string }
> = {
    meta_callback: {
        type: 'Erasure',
        tone: 'danger',
        source: 'Meta callback',
        via: 'Meta data-deletion callback',
    },
    meta_deauthorize: {
        type: 'Deauthorize',
        tone: 'info',
        source: 'Meta deauthorize',
        via: 'Meta deauthorize callback',
    },
    tenant_request: {
        type: 'Workspace deletion',
        tone: 'warning',
        source: 'Owner request',
        via: 'workspace owner request',
    },
};

const STATUS: Record<Status, { label: string; tone: BadgeTone }> = {
    received: { label: 'Pending', tone: 'neutral' },
    processing: { label: 'Processing', tone: 'info' },
    completed: { label: 'Done', tone: 'success' },
    failed: { label: 'Failed', tone: 'danger' },
};

const STEP: Record<string, string> = {
    received: 'Callback received',
    processing: 'Deletion started',
    channels_disconnected: 'Channels disconnected, tokens wiped',
    channels_reauth: 'Channels set to needs re-auth, tokens wiped',
    identities_deleted: 'Contact identities deleted',
    completed: 'Completed, confirmation code issued',
    failed: 'Deletion failed',
    rerun: 'Re-run requested',
    resolved: 'Marked resolved',
};

/** "63•••8812": Meta app-scoped ids are shown masked in the table, in full in the detail. */
const mask = (id: string | null) =>
    !id ? '—' : id.length <= 8 ? id : `${id.slice(0, 2)}•••${id.slice(-4)}`;

function duration(sec: number | null): string {
    if (sec === null) {
        return '—';
    }

    if (sec < 60) {
        return `${num(Math.max(1, sec))} s`;
    }

    if (sec < 3600) {
        return `${num(sec / 60)} min`;
    }

    if (sec < 86400) {
        return `${num(sec / 3600, 1)} h`;
    }

    return `${num(sec / 86400, 1)} days`;
}

function nextStep(r: DeletionRequest): string {
    if (r.resolution) {
        return 'Resolved manually';
    }

    if (r.source === 'meta_deauthorize') {
        return r.deleted.channels
            ? `${num(r.deleted.channels)} channel${r.deleted.channels === 1 ? '' : 's'} need re-auth`
            : 'No live channel matched';
    }

    switch (r.status) {
        case 'completed':
            return 'Confirmation code issued';
        case 'failed':
            return 'Re-run or resolve by hand';
        case 'processing':
            return 'Purging channels and identities';
        default:
            return 'Waiting to process';
    }
}

function StatusChip({ r }: { r: DeletionRequest }) {
    if (r.overdue) {
        return (
            <Badge tone="danger" size="sm" icon={<Clock />}>
                Overdue
            </Badge>
        );
    }

    const s = STATUS[r.status];

    return (
        <Badge tone={s.tone} size="sm" dot>
            {r.resolution ? 'Resolved' : s.label}
        </Badge>
    );
}

/** Admin console · Compliance · data requests (Figma 37:50248, spec §6.3 #21 L1: deletion callback log). */
export default function AdminCompliance({
    filters,
    kpis,
    counts,
    requests,
    selected,
    workspace_deletions,
    recovery_days,
}: Props) {
    const [q, setQ] = React.useState(filters.q ?? '');
    const [policyOpen, setPolicyOpen] = React.useState(false);
    const [resolveOpen, setResolveOpen] = React.useState(false);
    const [rerunning, setRerunning] = React.useState(false);

    React.useEffect(() => {
        if ((filters.q ?? '') === q) {
            return;
        }

        const id = window.setTimeout(() => setFilter('q', q), 300);

        return () => window.clearTimeout(id);
    }, [q, filters.q]);

    const select = (id: string) => {
        const url = new URL(window.location.href);
        url.searchParams.set('request', id);
        router.get(
            url.pathname + url.search,
            {},
            { preserveScroll: true, preserveState: true, only: ['selected'] },
        );
    };

    const runAgain = (r: DeletionRequest) =>
        router.post(
            rerun(r.id).url,
            {},
            {
                preserveScroll: true,
                onStart: () => setRerunning(true),
                onFinish: () => setRerunning(false),
            },
        );

    const exportUrl = exportMethod({
        query: {
            status: filters.status,
            type: filters.type ?? undefined,
            range: filters.range,
            q: filters.q ?? undefined,
        },
    }).url;

    const isWorkspaces = filters.status === 'workspaces';

    return (
        <>
            <Head title="Compliance · Admin" />
            <PageHeader
                title="Compliance · data requests"
                description={`Meta data-deletion callbacks, deauthorize events and workspace deletions. Target: complete within ${num(kpis.sla_days)} days; the Meta callback returns a status URL.`}
                actions={
                    <>
                        <Button
                            variant="secondary"
                            leadingIcon={<Shield />}
                            onClick={() => setPolicyOpen(true)}
                        >
                            Retention policy
                        </Button>
                        <Button
                            variant="secondary"
                            leadingIcon={<CloudDownload />}
                            asChild
                        >
                            <a href={exportUrl} download>
                                Export register
                            </a>
                        </Button>
                    </>
                }
            />

            {kpis.overdue > 0 ? (
                <Alert
                    type="error"
                    title={`${num(kpis.overdue)} request${kpis.overdue === 1 ? '' : 's'} open for more than ${num(kpis.sla_days)} days`}
                    description="Meta expects deletions to be completed. Re-run the deletion or resolve it with a reason."
                />
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    label="Open requests"
                    value={num(kpis.open)}
                    sub={
                        kpis.failed
                            ? `${num(kpis.failed)} failed`
                            : `${num(kpis.due_this_week)} due this week`
                    }
                    subTone={
                        kpis.failed || kpis.due_this_week ? 'danger' : 'neutral'
                    }
                    spark={kpis.series.received}
                    sparkTone="warning"
                />
                <StatCard
                    label="Median completion"
                    value={duration(kpis.median_completion_sec)}
                    sub={`SLA ${num(kpis.sla_days)} days`}
                    spark={kpis.series.completed}
                    sparkTone="success"
                />
                <StatCard
                    label="Callbacks (30d)"
                    value={num(kpis.callbacks_30d)}
                    sub={
                        kpis.callbacks_failed_30d
                            ? `${num(kpis.callbacks_failed_30d)} not confirmed`
                            : kpis.callbacks_30d
                              ? 'all confirmed'
                              : 'none received'
                    }
                    subTone={kpis.callbacks_failed_30d ? 'danger' : 'neutral'}
                    spark={kpis.series.callbacks}
                    sparkTone="ai"
                />
                <StatCard
                    label="Overdue"
                    value={num(kpis.overdue)}
                    sub={
                        kpis.overdue ? `open > ${num(kpis.sla_days)} days` : '—'
                    }
                    subTone={kpis.overdue ? 'danger' : 'neutral'}
                    spark={kpis.series.failed}
                    sparkTone={kpis.overdue ? 'danger' : 'success'}
                />
            </div>

            <Tabs
                value={filters.status}
                onValueChange={(v) =>
                    setFilter('status', v === 'open' ? null : v)
                }
            >
                <TabsList>
                    <TabsTrigger value="open" count={num(counts.open)}>
                        Open
                    </TabsTrigger>
                    <TabsTrigger value="failed" count={num(counts.failed)}>
                        Failed
                    </TabsTrigger>
                    <TabsTrigger
                        value="completed"
                        count={num(counts.completed)}
                    >
                        Completed
                    </TabsTrigger>
                    <TabsTrigger value="all" count={num(counts.all)}>
                        All
                    </TabsTrigger>
                    <TabsTrigger
                        value="workspaces"
                        count={num(counts.workspaces)}
                    >
                        Workspace deletions
                    </TabsTrigger>
                </TabsList>
            </Tabs>

            <div className="flex flex-wrap items-center gap-2">
                <SearchInput
                    size="sm"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onClear={() => setQ('')}
                    placeholder={
                        isWorkspaces
                            ? 'Workspace name, slug or owner email'
                            : 'Meta user id, confirmation code or tenant'
                    }
                    containerClassName="w-full max-w-[364px]"
                    aria-label="Search data requests"
                />
                {!isWorkspaces ? (
                    <>
                        <Select
                            value={filters.type ?? 'any'}
                            onValueChange={(v) => setFilter('type', v)}
                        >
                            <SelectTrigger
                                size="sm"
                                className="w-[200px]"
                                aria-label="Type"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="any">Type: Any</SelectItem>
                                <SelectItem value="meta_callback">
                                    Type: Erasure (callback)
                                </SelectItem>
                                <SelectItem value="meta_deauthorize">
                                    Type: Deauthorize
                                </SelectItem>
                            </SelectContent>
                        </Select>
                        <Select
                            value={filters.range}
                            onValueChange={(v) =>
                                setFilter('range', v === 'all' ? null : v)
                            }
                        >
                            <SelectTrigger
                                size="sm"
                                className="w-[170px]"
                                aria-label="Received"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="7">Last 7 days</SelectItem>
                                <SelectItem value="30">Last 30 days</SelectItem>
                                <SelectItem value="90">Last 90 days</SelectItem>
                                <SelectItem value="all">Any time</SelectItem>
                            </SelectContent>
                        </Select>
                    </>
                ) : null}
            </div>

            {isWorkspaces && workspace_deletions ? (
                <WorkspaceDeletions
                    page={workspace_deletions}
                    recoveryDays={recovery_days}
                />
            ) : requests ? (
                <>
                    {requests.data.length === 0 ? (
                        <EmptyState
                            tone={
                                filters.status === 'open'
                                    ? 'success'
                                    : 'neutral'
                            }
                            icon={
                                filters.status === 'open' ? (
                                    <ShieldCheck />
                                ) : (
                                    <Trash2 />
                                )
                            }
                            title={
                                filters.status === 'open' && !filters.q
                                    ? 'No open data requests'
                                    : 'No requests match'
                            }
                            description={
                                filters.status === 'open' && !filters.q
                                    ? 'Every Meta data-deletion callback has been completed.'
                                    : 'Widen the date range or clear a filter.'
                            }
                        />
                    ) : (
                        <div className="flex flex-col gap-4">
                            <TableContainer>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Request</TableHead>
                                            <TableHead>Type</TableHead>
                                            <TableHead>Source</TableHead>
                                            <TableHead>
                                                Subject · tenant
                                            </TableHead>
                                            <TableHead>Next step</TableHead>
                                            <TableHead>Due</TableHead>
                                            <TableHead>Status</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {requests.data.map((r) => (
                                            <TableRow
                                                key={r.id}
                                                selected={selected?.id === r.id}
                                                className="cursor-pointer"
                                                onClick={() => select(r.id)}
                                            >
                                                <TableCell className="font-mono-id text-caption whitespace-nowrap text-primary">
                                                    {r.ref}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge
                                                        tone={
                                                            SOURCE[r.source]
                                                                .tone
                                                        }
                                                        size="sm"
                                                    >
                                                        {SOURCE[r.source].type}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-secondary">
                                                    {SOURCE[r.source].source}
                                                </TableCell>
                                                <TableCell>
                                                    <span className="flex min-w-0 flex-col">
                                                        <span className="truncate font-mono-id text-caption text-primary">
                                                            ID{' '}
                                                            {mask(
                                                                r.provider_user_id,
                                                            )}
                                                            {r.channel
                                                                ? ` (${CHANNEL_NAMES[r.channel.type] ?? r.channel.type})`
                                                                : ''}
                                                        </span>
                                                        <span className="truncate text-caption text-secondary">
                                                            {r.workspace
                                                                ?.name ??
                                                                'No tenant matched'}
                                                        </span>
                                                    </span>
                                                </TableCell>
                                                <TableCell className="max-w-[220px] text-secondary">
                                                    {nextStep(r)}
                                                </TableCell>
                                                <TableCell
                                                    className={cn(
                                                        'whitespace-nowrap',
                                                        r.overdue
                                                            ? 'text-danger-text'
                                                            : 'text-primary',
                                                    )}
                                                >
                                                    {r.open
                                                        ? `Due ${date(r.due_at, false)}`
                                                        : `Done ${date(r.completed_at, false)}`}
                                                </TableCell>
                                                <TableCell>
                                                    <StatusChip r={r} />
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                            <PageLinks page={requests} noun="requests" />
                        </div>
                    )}

                    {selected ? (
                        <RequestDetail
                            r={selected}
                            rerunning={rerunning}
                            onRerun={() => runAgain(selected)}
                            onResolve={() => setResolveOpen(true)}
                        />
                    ) : null}

                    {selected ? (
                        <ReasonDialog
                            open={resolveOpen}
                            onOpenChange={setResolveOpen}
                            title={`Resolve ${selected.ref}`}
                            description="Mark this request as completed by hand (for example the data was removed manually, or the callback is a duplicate). The public status page will show it as completed. Your reason is audited."
                            confirmLabel="Mark resolved"
                            action={resolve(selected.id)}
                        />
                    ) : null}
                </>
            ) : null}

            <RetentionPolicyDialog
                open={policyOpen}
                onOpenChange={setPolicyOpen}
                slaDays={kpis.sla_days}
                recoveryDays={recovery_days}
            />
        </>
    );
}

function RequestDetail({
    r,
    rerunning,
    onRerun,
    onResolve,
}: {
    r: DeletionRequest;
    rerunning: boolean;
    onRerun: () => void;
    onResolve: () => void;
}) {
    const canRerun = r.open && r.source === 'meta_callback';

    return (
        <Panel
            title={`${r.ref} · ${SOURCE[r.source].type} for ID ${mask(r.provider_user_id)}`}
        >
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <KeyValue
                    items={[
                        {
                            label: 'Received',
                            value: `${date(r.created_at)} ${clock(r.created_at).slice(0, 5)} via ${SOURCE[r.source].via}`,
                        },
                        {
                            label: 'Meta user id',
                            value: (
                                <span className="font-mono-id break-all">
                                    {r.provider_user_id ?? '—'}
                                </span>
                            ),
                        },
                        {
                            label: 'Tenant',
                            value: r.workspace ? (
                                <Link
                                    href={tenantShow(r.workspace.id).url}
                                    className="text-link hover:underline"
                                >
                                    {r.workspace.name}
                                </Link>
                            ) : (
                                'No tenant matched'
                            ),
                        },
                        {
                            label: 'Channel',
                            value: r.channel ? (
                                <span className="flex items-center gap-2">
                                    <ChannelIcon
                                        channel={r.channel.type as 'messenger'}
                                        size={16}
                                    />
                                    {r.channel.name}
                                </span>
                            ) : (
                                '—'
                            ),
                        },
                        {
                            label: 'Status URL',
                            value: (
                                <a
                                    href={r.status_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-mono-id break-all text-link hover:underline"
                                >
                                    {r.status_url.replace(
                                        /^https?:\/\/[^/]+/,
                                        'https://…',
                                    )}
                                </a>
                            ),
                        },
                        {
                            label: 'Scope',
                            value:
                                r.source === 'meta_deauthorize'
                                    ? `${num(r.deleted.channels)} channel(s) set to needs re-auth, tokens wiped`
                                    : `${num(r.deleted.channels)} channel(s) disconnected, ${num(r.deleted.identities)} contact identit${r.deleted.identities === 1 ? 'y' : 'ies'} deleted`,
                        },
                        {
                            label: 'Due',
                            value: (
                                <span
                                    className={cn(
                                        r.overdue && 'text-danger-text',
                                    )}
                                >
                                    {date(r.due_at)}
                                    {r.overdue ? ' · overdue' : ''}
                                </span>
                            ),
                        },
                        ...(r.attempts > 1
                            ? [{ label: 'Attempts', value: num(r.attempts) }]
                            : []),
                        ...(r.error
                            ? [
                                  {
                                      label: 'Error',
                                      value: (
                                          <span className="font-mono-id text-caption text-danger-text">
                                              {r.error}
                                          </span>
                                      ),
                                  },
                              ]
                            : []),
                        ...(r.resolution
                            ? [
                                  {
                                      label: 'Resolution',
                                      value: `${r.resolution.reason ?? ''}${r.resolution.by ? ` · ${r.resolution.by}` : ''}`,
                                  },
                              ]
                            : []),
                    ]}
                />

                <div className="flex flex-col gap-3 rounded-md bg-subtle p-4">
                    <h3 className="text-label text-primary">
                        Processing timeline
                    </h3>
                    {r.timeline.length === 0 ? (
                        <p className="text-body-sm text-secondary">
                            No steps recorded for this request.
                        </p>
                    ) : (
                        <ol className="flex flex-col gap-2">
                            {r.timeline.map((s, i) => (
                                <li
                                    key={`${s.event}-${i}`}
                                    className="flex items-start gap-2 text-body-sm"
                                >
                                    {s.event === 'failed' ? (
                                        <CircleX
                                            className="mt-0.5 size-4 shrink-0 text-danger"
                                            aria-hidden
                                        />
                                    ) : s.event === 'processing' ||
                                      s.event === 'rerun' ? (
                                        <Circle
                                            className="mt-0.5 size-4 shrink-0 text-secondary"
                                            aria-hidden
                                        />
                                    ) : (
                                        <CheckCircle2
                                            className="mt-0.5 size-4 shrink-0 text-success"
                                            aria-hidden
                                        />
                                    )}
                                    <span className="flex min-w-0 flex-1 flex-col">
                                        <span className="text-primary">
                                            {STEP[s.event] ?? s.event}
                                            {s.note &&
                                            (s.event ===
                                                'channels_disconnected' ||
                                                s.event === 'channels_reauth' ||
                                                s.event ===
                                                    'identities_deleted')
                                                ? ` (${s.note})`
                                                : ''}
                                        </span>
                                        {s.note && !/^\d+$/.test(s.note) ? (
                                            <span className="text-caption break-words text-secondary">
                                                {s.note}
                                            </span>
                                        ) : null}
                                    </span>
                                    <span className="shrink-0 font-mono-id text-caption text-secondary">
                                        {date(s.at, false)} {clock(s.at)}
                                        {s.actor ? ` · ${s.actor}` : ''}
                                    </span>
                                </li>
                            ))}
                        </ol>
                    )}
                </div>
            </div>

            {r.open ? (
                <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                        variant="ghost"
                        leadingIcon={<X />}
                        onClick={onResolve}
                    >
                        Mark resolved…
                    </Button>
                    {canRerun ? (
                        <Button
                            variant="danger"
                            leadingIcon={<RotateCcw />}
                            loading={rerunning}
                            onClick={onRerun}
                        >
                            Re-run deletion
                        </Button>
                    ) : null}
                </div>
            ) : null}
        </Panel>
    );
}

function WorkspaceDeletions({
    page,
    recoveryDays,
}: {
    page: NonNullable<Props['workspace_deletions']>;
    recoveryDays: number;
}) {
    return (
        <div className="flex flex-col gap-4">
            <Alert
                type="info"
                title={`Deleted workspaces stay recoverable for ${num(recoveryDays)} days`}
                description="Owners delete their workspace from Settings. Restore and early hard delete from the console arrive in L2; until then the retention job purges after the cooling-off window."
            />
            {page.data.length === 0 ? (
                <EmptyState
                    icon={<Trash2 />}
                    title="No workspace deletions"
                    description="No owner has deleted a workspace."
                />
            ) : (
                <>
                    <TableContainer>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Workspace</TableHead>
                                    <TableHead>Plan</TableHead>
                                    <TableHead>Owner</TableHead>
                                    <TableHead>Deleted</TableHead>
                                    <TableHead>Hard delete</TableHead>
                                    <TableHead>Status</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {page.data.map((w) => (
                                    <TableRow key={w.id}>
                                        <TableCell>
                                            <span className="flex min-w-0 flex-col">
                                                <span className="truncate text-label text-primary">
                                                    {w.name}
                                                </span>
                                                <span className="truncate font-mono-id text-caption text-secondary">
                                                    {w.slug}
                                                </span>
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-secondary">
                                            {planName(w.plan)}
                                        </TableCell>
                                        <TableCell>
                                            <span className="flex min-w-0 flex-col">
                                                <span className="truncate text-primary">
                                                    {w.owner?.name ?? '—'}
                                                </span>
                                                <span className="truncate text-caption text-secondary">
                                                    {w.owner?.email ?? ''}
                                                </span>
                                            </span>
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap text-secondary">
                                            {date(w.deleted_at)}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap text-primary">
                                            {date(w.purge_at)}
                                        </TableCell>
                                        <TableCell>
                                            {w.days_left > 0 ? (
                                                <Badge
                                                    tone="warning"
                                                    size="sm"
                                                    dot
                                                >
                                                    Cooling-off ·{' '}
                                                    {num(w.days_left)}d left
                                                </Badge>
                                            ) : (
                                                <Badge
                                                    tone="danger"
                                                    size="sm"
                                                    dot
                                                >
                                                    Purge due
                                                </Badge>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                    <PageLinks
                        page={{
                            data: page.data,
                            meta: page.meta,
                            links: {
                                first: null,
                                last: null,
                                prev: null,
                                next: null,
                            },
                        }}
                        noun="workspaces"
                    />
                </>
            )}
        </div>
    );
}

function RetentionPolicyDialog({
    open,
    onOpenChange,
    slaDays,
    recoveryDays,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    slaDays: number;
    recoveryDays: number;
}) {
    const rules = [
        {
            title: 'Meta data-deletion callback',
            body: `Verified signed request → the user's channels are disconnected (tokens wiped) and their contact identities deleted in every workspace. A confirmation code and status URL are returned immediately. Target: done within ${num(slaDays)} days; open requests past that are flagged overdue.`,
        },
        {
            title: 'Meta deauthorize callback',
            body: 'The app was removed on Facebook: matching channels go to needs re-auth and their tokens are wiped. Logged here for the register.',
        },
        {
            title: 'Workspace deletion',
            body: `Soft delete by the owner. Recoverable for ${num(recoveryDays)} days, then purged by the retention job.`,
        },
    ];

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="md" lang="en">
                <DialogHeader>
                    <DialogTitle>Retention policy</DialogTitle>
                    <DialogDescription className="text-body-sm">
                        How data requests are handled today (L1).
                    </DialogDescription>
                </DialogHeader>
                <DialogBody>
                    <ul className="flex flex-col gap-4">
                        {rules.map((r) => (
                            <li key={r.title} className="flex flex-col gap-1">
                                <span className="text-label text-primary">
                                    {r.title}
                                </span>
                                <span className="text-body-sm text-secondary">
                                    {r.body}
                                </span>
                            </li>
                        ))}
                    </ul>
                </DialogBody>
                <DialogFooter>
                    <Button
                        variant="secondary"
                        onClick={() => onOpenChange(false)}
                    >
                        Close
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
