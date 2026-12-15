import { Head, Link, router } from '@inertiajs/react';
import { MoreHorizontal, SearchX } from 'lucide-react';
import * as React from 'react';
import { ChannelIcon } from '@/components/ui/channel-icon';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { IconButton } from '@/components/ui/icon-button';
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
import { Badge } from '@/components/ui/badge';
import { ImpersonateDialog } from '@/components/workspace/admin/dialogs';
import { useAdminAccess } from '@/hooks/use-admin-access';
import {
    CHANNEL_NAMES,
    num,
    planName,
    relative,
} from '@/components/workspace/admin/format';
import type { Paginated, Tenant } from '@/components/workspace/admin/types';
import {
    HealthChip,
    PageLinks,
    StatCard,
    TenantStatusBadge,
    setFilter,
} from '@/components/workspace/admin/ui';
import {
    index as tenantsIndex,
    show as tenantShow,
} from '@/routes/admin/tenants';

type Props = {
    filters: {
        q?: string;
        status?: string;
        health?: string;
        plan?: string;
        channel?: string;
    };
    counts: {
        all: number;
        active: number;
        suspended: number;
        new_month: number;
        new_7d: number;
        no_channels: number;
        broken: number;
    };
    plans: string[];
    tenants: Paginated<Tenant>;
};

/** Admin console · Tenants (Figma 33:74821). Plan is read-only (billing owns plan changes). */
export default function AdminTenants({
    filters,
    counts,
    plans,
    tenants,
}: Props) {
    const [q, setQ] = React.useState(filters.q ?? '');
    const [impersonate, setImpersonate] = React.useState<Tenant | null>(null);
    const canImpersonate = useAdminAccess().canEdit('impersonation');

    React.useEffect(() => {
        if ((filters.q ?? '') === q) {
            return;
        }

        const id = window.setTimeout(() => setFilter('q', q), 300);

        return () => window.clearTimeout(id);
    }, [q, filters.q]);

    return (
        <>
            <Head title="Tenants · Admin" />
            <PageHeader
                title="Tenants"
                description={`${num(counts.active)} active tenants · ${num(counts.all)} workspaces · list views never show customer message content`}
            />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    label="Active tenants"
                    value={num(counts.active)}
                    sub={`+${num(counts.new_month)} this month`}
                    subTone="success"
                />
                <StatCard
                    label="New in the last 7 days"
                    value={num(counts.new_7d)}
                    sub="new workspaces"
                />
                <StatCard
                    label="Suspended"
                    value={num(counts.suspended)}
                    sub="members see WORKSPACE_SUSPENDED"
                    subTone={counts.suspended ? 'danger' : 'neutral'}
                />
                <StatCard
                    label="Broken channel health"
                    value={num(counts.broken)}
                    sub={`${num(counts.no_channels)} without channels`}
                    subTone={counts.broken ? 'danger' : 'neutral'}
                />
            </div>

            <Tabs
                value={filters.status ?? 'all'}
                onValueChange={(v) =>
                    setFilter('status', v === 'all' ? null : v)
                }
            >
                <TabsList>
                    <TabsTrigger value="all" count={num(counts.all)}>
                        All
                    </TabsTrigger>
                    <TabsTrigger value="active" count={num(counts.active)}>
                        Active
                    </TabsTrigger>
                    <TabsTrigger
                        value="suspended"
                        count={num(counts.suspended)}
                    >
                        Suspended
                    </TabsTrigger>
                </TabsList>
            </Tabs>

            <div className="flex flex-wrap items-center gap-2">
                <SearchInput
                    size="sm"
                    shortcut
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onClear={() => setQ('')}
                    placeholder="Name, owner email, phone, Page ID, IG ID, WABA ID"
                    containerClassName="w-full max-w-[364px]"
                    aria-label="Search tenants"
                />
                <FilterSelect
                    label="Plan"
                    value={filters.plan}
                    onChange={(v) => setFilter('plan', v)}
                    options={plans.map((p) => ({
                        value: p,
                        label: planName(p),
                    }))}
                />
                <FilterSelect
                    label="Health"
                    value={filters.health}
                    onChange={(v) => setFilter('health', v)}
                    options={[
                        { value: 'healthy', label: 'Healthy' },
                        { value: 'at_risk', label: 'At risk' },
                        { value: 'broken', label: 'Broken' },
                        { value: 'unknown', label: 'No channels' },
                    ]}
                />
                <FilterSelect
                    label="Channel"
                    value={filters.channel}
                    onChange={(v) => setFilter('channel', v)}
                    options={['messenger', 'instagram', 'whatsapp'].map(
                        (c) => ({
                            value: c,
                            label: CHANNEL_NAMES[c],
                        }),
                    )}
                />
            </div>

            {tenants.data.length === 0 ? (
                <EmptyState
                    icon={<SearchX />}
                    title="No tenants match these filters"
                    description="Try another name, phone or Page ID, or clear the filters."
                    actions={
                        <Link
                            href={tenantsIndex().url}
                            className="text-label text-link hover:underline"
                        >
                            Clear filters
                        </Link>
                    }
                />
            ) : (
                <TableContainer>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Tenant</TableHead>
                                <TableHead>Plan</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead align="end">
                                    AI replies (30d)
                                </TableHead>
                                <TableHead>Channels</TableHead>
                                <TableHead>Last active</TableHead>
                                <TableHead>Health</TableHead>
                                <TableHead>Flags</TableHead>
                                <TableHead className="w-12">
                                    <span className="sr-only">Actions</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {tenants.data.map((t) => (
                                <TableRow
                                    key={t.id}
                                    className="cursor-pointer"
                                    onClick={() =>
                                        router.visit(tenantShow(t.id).url)
                                    }
                                >
                                    <TableCell>
                                        <Link
                                            href={tenantShow(t.id).url}
                                            className="flex min-w-0 flex-col outline-none focus-visible:shadow-focus"
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            <span className="truncate text-label-lg text-primary">
                                                {t.name}
                                            </span>
                                            <span className="truncate text-caption text-secondary">
                                                {t.owner?.name ?? '—'}
                                                {t.phone ? ` · ${t.phone}` : ''}
                                            </span>
                                        </Link>
                                    </TableCell>
                                    <TableCell>
                                        <span className="text-label text-primary">
                                            {planName(t.plan)}
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        <TenantStatusBadge status={t.status} />
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {num(t.ai_replies_30d ?? 0)}
                                    </TableCell>
                                    <TableCell>
                                        <span className="flex items-center gap-1.5">
                                            {(t.channel_types ?? []).length ? (
                                                (t.channel_types ?? []).map(
                                                    (c) => (
                                                        <ChannelIcon
                                                            key={c}
                                                            channel={
                                                                c ===
                                                                'fb_comments'
                                                                    ? 'facebook'
                                                                    : c
                                                            }
                                                            size={16}
                                                            title={
                                                                CHANNEL_NAMES[c]
                                                            }
                                                        />
                                                    ),
                                                )
                                            ) : (
                                                <span className="text-tertiary">
                                                    —
                                                </span>
                                            )}
                                        </span>
                                    </TableCell>
                                    <TableCell className="whitespace-nowrap text-secondary">
                                        {relative(t.last_active_at)}
                                    </TableCell>
                                    <TableCell>
                                        <HealthChip
                                            health={t.health ?? 'unknown'}
                                        />
                                    </TableCell>
                                    <TableCell>
                                        {t.status === 'suspended' ? (
                                            <Badge tone="danger" size="sm">
                                                {t.suspended_reason
                                                    ? 'Suspended'
                                                    : 'Hold'}
                                            </Badge>
                                        ) : t.overrides_count ? (
                                            <Badge tone="info" size="sm">
                                                {num(t.overrides_count)}{' '}
                                                override
                                                {t.overrides_count > 1
                                                    ? 's'
                                                    : ''}
                                            </Badge>
                                        ) : (
                                            <span className="text-tertiary">
                                                —
                                            </span>
                                        )}
                                    </TableCell>
                                    <TableCell
                                        onClick={(e) => e.stopPropagation()}
                                    >
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <IconButton
                                                    label={`Actions for ${t.name}`}
                                                    icon={<MoreHorizontal />}
                                                    size="sm"
                                                />
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuItem asChild>
                                                    <Link
                                                        href={
                                                            tenantShow(t.id).url
                                                        }
                                                    >
                                                        Open tenant
                                                    </Link>
                                                </DropdownMenuItem>
                                                {canImpersonate ? (
                                                    <DropdownMenuItem
                                                        onSelect={() =>
                                                            setImpersonate(t)
                                                        }
                                                    >
                                                        Impersonate…
                                                    </DropdownMenuItem>
                                                ) : null}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            <PageLinks page={tenants} noun="workspaces" />

            {impersonate ? (
                <ImpersonateDialog
                    open
                    onOpenChange={(o) => !o && setImpersonate(null)}
                    tenant={impersonate}
                />
            ) : null}
        </>
    );
}

function FilterSelect({
    label,
    value,
    onChange,
    options,
}: {
    label: string;
    value?: string;
    onChange: (value: string) => void;
    options: { value: string; label: string }[];
}) {
    return (
        <Select value={value ?? 'any'} onValueChange={onChange}>
            <SelectTrigger size="sm" className="w-[150px]" aria-label={label}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="any">{label}: Any</SelectItem>
                {options.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                        {label}: {o.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}
