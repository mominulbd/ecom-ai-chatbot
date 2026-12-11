import { Head, Link, router } from '@inertiajs/react';
import { ScrollText } from 'lucide-react';
import * as React from 'react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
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
import { clock, date } from '@/components/workspace/admin/format';
import type { AuditEvent, Paginated } from '@/components/workspace/admin/types';
import {
    KeyValue,
    PageLinks,
    Panel,
    setFilter,
} from '@/components/workspace/admin/ui';
import { index as auditIndex } from '@/routes/admin/audit';
import { show as tenantShow } from '@/routes/admin/tenants';

type Props = {
    filters: {
        q?: string;
        actor?: string;
        action?: string;
        workspace?: string;
        risk?: string;
        days: number;
    };
    events: Paginated<AuditEvent>;
    selected: AuditEvent | null;
    actions: string[];
};

const RISK: Record<AuditEvent['risk'], { tone: BadgeTone; label: string }> = {
    low: { tone: 'neutral', label: 'Low' },
    medium: { tone: 'info', label: 'Medium' },
    high: { tone: 'warning', label: 'High' },
    critical: { tone: 'danger', label: 'Critical' },
};

const ACTOR: Record<string, string> = {
    user: 'Tenant user',
    platform_admin: 'Platform admin',
    ai: 'AI',
    system: 'System',
};

function DiffView({ diff }: { diff: Record<string, unknown> }) {
    const before = (diff.before ?? null) as Record<string, unknown> | null;
    const after = (diff.after ?? null) as Record<string, unknown> | null;

    if (before || after) {
        const keys = Array.from(
            new Set([
                ...Object.keys(before ?? {}),
                ...Object.keys(after ?? {}),
            ]),
        );

        return (
            <div className="grid grid-cols-2 gap-2 font-mono-id text-caption">
                <span className="text-overline text-secondary">Before</span>
                <span className="text-overline text-secondary">After</span>
                {keys.map((k) => (
                    <React.Fragment key={k}>
                        <span className="rounded-sm bg-danger-subtle px-2 py-1 break-all text-danger-text">
                            {k}: {JSON.stringify(before?.[k] ?? null)}
                        </span>
                        <span className="rounded-sm bg-success-subtle px-2 py-1 break-all text-success-text">
                            {k}: {JSON.stringify(after?.[k] ?? null)}
                        </span>
                    </React.Fragment>
                ))}
            </div>
        );
    }

    return (
        <pre className="overflow-x-auto rounded-md bg-subtle p-3 font-mono-id text-caption text-primary">
            {JSON.stringify(diff, null, 2)}
        </pre>
    );
}

/** Admin console · Audit log (Figma 37:50884). Every privileged action, across all tenants. */
export default function AdminAudit({
    filters,
    events,
    selected,
    actions,
}: Props) {
    const [q, setQ] = React.useState(filters.q ?? '');

    React.useEffect(() => {
        if ((filters.q ?? '') === q) {
            return;
        }

        const id = window.setTimeout(() => setFilter('q', q), 300);

        return () => window.clearTimeout(id);
    }, [q, filters.q]);

    const select = (id: string) => {
        const url = new URL(window.location.href);
        url.searchParams.set('event', id);
        router.get(
            url.pathname + url.search,
            {},
            { preserveScroll: true, preserveState: true, only: ['selected'] },
        );
    };

    return (
        <>
            <Head title="Audit log · Admin" />
            <PageHeader
                title="Audit log"
                description="Every privileged action, who did it and why. Support page views are hidden unless you filter by action."
                actions={
                    <Select
                        value={String(filters.days)}
                        onValueChange={(v) =>
                            setFilter('days', v === '7' ? null : v)
                        }
                    >
                        <SelectTrigger
                            size="sm"
                            className="w-[150px]"
                            aria-label="Date range"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="1">Last 24 hours</SelectItem>
                            <SelectItem value="7">Last 7 days</SelectItem>
                            <SelectItem value="30">Last 30 days</SelectItem>
                            <SelectItem value="90">Last 90 days</SelectItem>
                        </SelectContent>
                    </Select>
                }
            />

            <div className="flex flex-wrap items-center gap-2">
                <SearchInput
                    size="sm"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onClear={() => setQ('')}
                    placeholder="Action, actor, tenant, IP or target id"
                    containerClassName="w-full max-w-[364px]"
                    aria-label="Search audit log"
                />
                <Select
                    value={filters.actor ?? 'any'}
                    onValueChange={(v) => setFilter('actor', v)}
                >
                    <SelectTrigger
                        size="sm"
                        className="w-[190px]"
                        aria-label="Actor"
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="any">Actor: Any</SelectItem>
                        {Object.entries(ACTOR).map(([v, l]) => (
                            <SelectItem key={v} value={v}>
                                Actor: {l}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Select
                    value={filters.action ?? 'any'}
                    onValueChange={(v) => setFilter('action', v)}
                >
                    <SelectTrigger
                        size="sm"
                        className="w-[190px]"
                        aria-label="Action"
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="any">Action: Any</SelectItem>
                        {actions.map((a) => (
                            <SelectItem key={a} value={a}>
                                Action: {a}.*
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Select
                    value={filters.risk ?? 'any'}
                    onValueChange={(v) => setFilter('risk', v)}
                >
                    <SelectTrigger
                        size="sm"
                        className="w-[150px]"
                        aria-label="Risk"
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="any">Risk: Any</SelectItem>
                        <SelectItem value="high">Risk: High+</SelectItem>
                    </SelectContent>
                </Select>
                {filters.workspace ? (
                    <Link
                        href={auditIndex().url}
                        className="text-label text-link hover:underline"
                    >
                        Clear tenant filter
                    </Link>
                ) : null}
            </div>

            <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_380px]">
                <div className="flex min-w-0 flex-col gap-4">
                    {events.data.length === 0 ? (
                        <EmptyState
                            icon={<ScrollText />}
                            title="No events match"
                            description="Widen the date range or clear a filter."
                        />
                    ) : (
                        <TableContainer>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Time</TableHead>
                                        <TableHead>Actor</TableHead>
                                        <TableHead>Action</TableHead>
                                        <TableHead>Tenant</TableHead>
                                        <TableHead>Risk</TableHead>
                                        <TableHead className="hidden 2xl:table-cell">
                                            IP
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {events.data.map((e) => (
                                        <TableRow
                                            key={e.id}
                                            selected={selected?.id === e.id}
                                            className="cursor-pointer"
                                            onClick={() => select(e.id)}
                                        >
                                            <TableCell className="font-mono-id text-caption whitespace-nowrap text-secondary">
                                                {date(e.created_at, false)}{' '}
                                                {clock(e.created_at)}
                                            </TableCell>
                                            <TableCell>
                                                <span className="flex min-w-0 flex-col">
                                                    <span className="truncate text-label text-primary">
                                                        {e.actor?.name ??
                                                            ACTOR[e.actor_type]}
                                                    </span>
                                                    <span className="truncate text-caption text-secondary">
                                                        {ACTOR[e.actor_type] ??
                                                            e.actor_type}
                                                        {e.impersonation_id
                                                            ? ' · via support session'
                                                            : ''}
                                                    </span>
                                                </span>
                                            </TableCell>
                                            <TableCell className="font-mono-id text-caption text-primary">
                                                {e.action}
                                            </TableCell>
                                            <TableCell className="max-w-[160px] truncate text-secondary">
                                                {e.workspace?.name ?? '—'}
                                            </TableCell>
                                            <TableCell>
                                                <Badge
                                                    tone={RISK[e.risk].tone}
                                                    size="sm"
                                                >
                                                    {RISK[e.risk].label}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="hidden font-mono-id text-caption text-secondary 2xl:table-cell">
                                                {e.ip ?? '—'}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                    <PageLinks page={events} noun="events" />
                </div>

                <Panel title="Event detail">
                    {selected ? (
                        <div className="flex flex-col gap-4">
                            <span className="flex flex-wrap items-center gap-2">
                                <span className="font-mono-id text-label text-primary">
                                    {selected.action}
                                </span>
                                <Badge
                                    tone={RISK[selected.risk].tone}
                                    size="sm"
                                >
                                    {RISK[selected.risk].label}
                                </Badge>
                            </span>
                            <KeyValue
                                items={[
                                    {
                                        label: 'When',
                                        value: `${date(selected.created_at)} · ${clock(selected.created_at)}`,
                                    },
                                    {
                                        label: 'Actor',
                                        value: `${selected.actor?.name ?? ACTOR[selected.actor_type]}${selected.actor?.email ? ` · ${selected.actor.email}` : ''}`,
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
                                    {
                                        label: 'Target',
                                        value: (
                                            <span className="font-mono-id break-all">
                                                {selected.target_type
                                                    ? `${selected.target_type.split('\\').pop()} · ${selected.target_id ?? ''}`
                                                    : '—'}
                                            </span>
                                        ),
                                    },
                                    {
                                        label: 'Reason',
                                        value: selected.reason ?? '—',
                                    },
                                    {
                                        label: 'IP',
                                        value: (
                                            <span className="font-mono-id">
                                                {selected.ip ?? '—'}
                                            </span>
                                        ),
                                    },
                                    {
                                        label: 'Request',
                                        value: (
                                            <span className="font-mono-id break-all">
                                                {selected.request_id ?? '—'}
                                            </span>
                                        ),
                                    },
                                    ...(selected.impersonation_id
                                        ? [
                                              {
                                                  label: 'Support session',
                                                  value: (
                                                      <span className="font-mono-id break-all">
                                                          {
                                                              selected.impersonation_id
                                                          }
                                                      </span>
                                                  ),
                                              },
                                          ]
                                        : []),
                                ]}
                            />
                            {selected.diff &&
                            Object.keys(selected.diff).length ? (
                                <DiffView diff={selected.diff} />
                            ) : null}
                        </div>
                    ) : (
                        <p className="text-body-sm text-secondary">
                            Select an event.
                        </p>
                    )}
                </Panel>
            </div>
        </>
    );
}
