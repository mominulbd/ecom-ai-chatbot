import { Head, Link, router, usePage } from '@inertiajs/react';
import { Eye, ShieldCheck, Square } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useAdminAccess } from '@/hooks/use-admin-access';
import { formatDuration } from '@/lib/format';
import { cn } from '@/lib/utils';
import { clock, date, num } from '@/components/workspace/admin/format';
import type {
    AuditEvent,
    ImpersonationItem,
    Paginated,
} from '@/components/workspace/admin/types';
import {
    KeyValue,
    PageLinks,
    Panel,
    StatCard,
} from '@/components/workspace/admin/ui';
import {
    end as endSession,
    index as impersonationIndex,
    stop,
} from '@/routes/admin/impersonation';
import { show as tenantShow } from '@/routes/admin/tenants';

type Props = {
    sessions: Paginated<ImpersonationItem>;
    selected: ImpersonationItem | null;
    page_views: AuditEvent[];
    stats: {
        total_30d: number;
        read_only_30d: number;
        write_30d: number;
        avg_duration_sec: number;
        active: number;
        active_admins: string[];
    };
    current_session_id: string | null;
};

const ROLE: Record<string, string> = {
    super_admin: 'Super Admin',
    support: 'Support',
    engineer: 'Engineer',
    content_manager: 'Content',
};

function StatusBadge({ status }: { status: ImpersonationItem['status'] }) {
    if (status === 'active') {
        return (
            <Badge tone="danger" size="sm" dot pulse>
                Active
            </Badge>
        );
    }

    return (
        <Badge tone="neutral" size="sm">
            {status === 'expired' ? 'Expired' : 'Ended'}
        </Badge>
    );
}

function ModeBadge({ mode }: { mode: ImpersonationItem['mode'] }) {
    return mode === 'write' ? (
        <Badge tone="warning" size="sm" icon={<ShieldCheck />}>
            Write
        </Badge>
    ) : (
        <Badge tone="info" size="sm" icon={<Eye />}>
            Read-only
        </Badge>
    );
}

/** Admin console · Impersonation log (Figma 34:127840). */
export default function AdminImpersonation({
    sessions,
    selected,
    page_views,
    stats,
    current_session_id,
}: Props) {
    const canEndOthers = useAdminAccess().canApprove('impersonation');
    const myId = usePage<{ auth: { user?: { id: string } | null } }>().props
        .auth.user?.id;
    const select = (id: string) =>
        router.get(
            impersonationIndex({
                query: { session: id, page: sessions.meta.current_page },
            }).url,
            {},
            {
                preserveScroll: true,
                preserveState: true,
                only: ['selected', 'page_views'],
            },
        );

    return (
        <>
            <Head title="Impersonation log · Admin" />
            <PageHeader
                title="Impersonation log"
                description="Every support session, who opened it, why, and every page they viewed. Tenants see these sessions in their own audit log."
            />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    label="Sessions (30d)"
                    value={num(stats.total_30d)}
                    sub="support sessions opened"
                />
                <StatCard
                    label="Read-only / write"
                    value={`${num(stats.read_only_30d)} / ${num(stats.write_30d)}`}
                    sub="write requires Super Admin"
                />
                <StatCard
                    label="Average duration"
                    value={formatDuration(stats.avg_duration_sec * 1000, 'en')}
                    sub="auto-ends at 15, 30 or 60 min"
                />
                <StatCard
                    label="Active now"
                    value={num(stats.active)}
                    sub={
                        stats.active_admins.length
                            ? stats.active_admins.join(', ')
                            : 'nobody is impersonating'
                    }
                    subTone={stats.active ? 'danger' : 'neutral'}
                />
            </div>

            <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_380px]">
                <div className="flex min-w-0 flex-col gap-4">
                    {sessions.data.length === 0 ? (
                        <EmptyState
                            icon={<Eye />}
                            title="No support sessions yet"
                            description="Start one from a tenant page with Impersonate. A reason is always required."
                        />
                    ) : (
                        <TableContainer>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Admin</TableHead>
                                        <TableHead>Tenant</TableHead>
                                        <TableHead>Mode</TableHead>
                                        <TableHead>Window</TableHead>
                                        <TableHead align="end">Pages</TableHead>
                                        <TableHead>Status</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {sessions.data.map((s) => (
                                        <TableRow
                                            key={s.id}
                                            selected={selected?.id === s.id}
                                            className="cursor-pointer"
                                            onClick={() => select(s.id)}
                                        >
                                            <TableCell>
                                                <span className="flex items-center gap-2">
                                                    <Avatar
                                                        name={s.admin?.name}
                                                        size="sm"
                                                    />
                                                    <span className="flex min-w-0 flex-col">
                                                        <span className="truncate text-label text-primary">
                                                            {s.admin?.name}
                                                        </span>
                                                        <span className="truncate text-caption text-secondary">
                                                            {ROLE[
                                                                s.admin?.role ??
                                                                    ''
                                                            ] ?? 'Admin'}
                                                        </span>
                                                    </span>
                                                </span>
                                            </TableCell>
                                            <TableCell>
                                                <span className="flex min-w-0 flex-col">
                                                    <span className="truncate text-label text-primary">
                                                        {s.workspace?.name ??
                                                            '—'}
                                                    </span>
                                                    <span className="truncate text-caption text-secondary">
                                                        {s.ticket_ref ??
                                                            'no ticket'}
                                                    </span>
                                                </span>
                                            </TableCell>
                                            <TableCell>
                                                <ModeBadge mode={s.mode} />
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap text-secondary tabular">
                                                <span className="flex flex-col">
                                                    <span>
                                                        {date(
                                                            s.started_at,
                                                            false,
                                                        )}
                                                    </span>
                                                    <span className="text-caption">
                                                        {clock(s.started_at)} –{' '}
                                                        {clock(
                                                            s.ended_at ??
                                                                s.expires_at,
                                                        )}
                                                    </span>
                                                </span>
                                            </TableCell>
                                            <TableCell
                                                align="end"
                                                className="tabular"
                                            >
                                                {num(s.page_views)}
                                            </TableCell>
                                            <TableCell>
                                                <StatusBadge
                                                    status={s.status}
                                                />
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                    <PageLinks page={sessions} noun="sessions" />
                </div>

                <Panel title="Session detail">
                    {selected ? (
                        <div className="flex flex-col gap-4">
                            <div className="flex flex-wrap items-center gap-2">
                                <ModeBadge mode={selected.mode} />
                                <StatusBadge status={selected.status} />
                            </div>
                            <KeyValue
                                items={[
                                    {
                                        label: 'Admin',
                                        value: `${selected.admin?.name ?? '—'} · ${selected.admin?.email ?? ''}`,
                                    },
                                    {
                                        label: 'Tenant',
                                        value: selected.workspace ? (
                                            <Link
                                                href={
                                                    tenantShow(
                                                        selected.workspace.id,
                                                    ).url
                                                }
                                                className="text-link hover:underline"
                                            >
                                                {selected.workspace.name}
                                            </Link>
                                        ) : (
                                            '—'
                                        ),
                                    },
                                    { label: 'Reason', value: selected.reason },
                                    {
                                        label: 'Ticket',
                                        value: selected.ticket_ref ?? '—',
                                    },
                                    {
                                        label: 'Window',
                                        value: `${date(selected.started_at)} · ${clock(selected.started_at)} – ${clock(selected.ended_at ?? selected.expires_at)}`,
                                    },
                                ]}
                            />
                            <div className="flex flex-col gap-2">
                                <h3 className="text-overline text-secondary">
                                    Page views
                                </h3>
                                {page_views.length ? (
                                    <ol className="flex flex-col">
                                        {page_views.map((e) => (
                                            <li
                                                key={e.id}
                                                className="flex gap-3 border-s border-default ps-3 pb-3 last:pb-0"
                                            >
                                                <span className="shrink-0 font-mono-id text-caption text-secondary">
                                                    {clock(e.created_at)}
                                                </span>
                                                <span
                                                    className={cn(
                                                        'min-w-0 text-caption break-all',
                                                        e.action ===
                                                            'impersonation.write'
                                                            ? 'text-warning-text'
                                                            : 'text-primary',
                                                    )}
                                                >
                                                    {String(
                                                        (
                                                            e.diff as {
                                                                path?: string;
                                                            } | null
                                                        )?.path ?? e.action,
                                                    )}
                                                </span>
                                            </li>
                                        ))}
                                    </ol>
                                ) : (
                                    <p className="text-body-sm text-secondary">
                                        No page views recorded.
                                    </p>
                                )}
                            </div>
                            {selected.status === 'active' &&
                            (selected.id === current_session_id ||
                                selected.admin?.id === myId ||
                                canEndOthers) ? (
                                <Button
                                    variant="danger"
                                    leadingIcon={<Square />}
                                    onClick={() =>
                                        selected.id === current_session_id
                                            ? router.post(stop().url)
                                            : router.post(
                                                  endSession(selected.id).url,
                                                  {},
                                                  { preserveScroll: true },
                                              )
                                    }
                                >
                                    End session now
                                </Button>
                            ) : null}
                        </div>
                    ) : (
                        <p className="text-body-sm text-secondary">
                            Select a session to see its page views.
                        </p>
                    )}
                </Panel>
            </div>
        </>
    );
}
