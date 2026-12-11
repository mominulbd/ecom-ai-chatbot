import { Head, Link } from '@inertiajs/react';
import { CheckCircle2 } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { ChannelIcon } from '@/components/ui/channel-icon';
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
import {
    CHANNEL_NAMES,
    date,
    num,
    pct,
    relative,
} from '@/components/workspace/admin/format';
import type { ChannelHealthItem } from '@/components/workspace/admin/types';
import { HealthChip, setFilter } from '@/components/workspace/admin/ui';
import { show as tenantShow } from '@/routes/admin/tenants';

type Summary = Record<
    string,
    { total: number; healthy: number; at_risk: number; broken: number }
>;

type Props = {
    filters: { q?: string; type?: string; health?: string };
    summary: Summary;
    counts: { broken: number; at_risk: number; healthy: number; all: number };
    health: 'broken' | 'at_risk' | 'healthy' | 'all';
    channels: ChannelHealthItem[];
};

const TYPES = ['messenger', 'instagram', 'whatsapp', 'fb_comments'] as const;

function riskDetail(c: ChannelHealthItem): string {
    if (c.status === 'needs_reauth') {
        return 'Owner must reconnect (token revoked or password changed)';
    }

    if (c.status === 'error') {
        return c.last_error ?? 'Channel reported an error';
    }

    if (!c.webhook_subscribed) {
        return 'Webhook subscription missing — no new messages arrive';
    }

    if (c.token_status !== 'valid') {
        return `Token ${c.token_status === 'expired' ? 'expired' : 'expires'} ${date(c.token_expires_at)}`;
    }

    if ((c.error_rate_24h ?? 0) >= 1) {
        return `${pct(c.error_rate_24h)} send errors in the last 24 h`;
    }

    return c.last_error ?? '—';
}

/** Admin console · Channel health (Figma 36:44076). Never shows tokens. */
export default function AdminChannels({
    filters,
    summary,
    counts,
    health,
    channels,
}: Props) {
    const [q, setQ] = React.useState(filters.q ?? '');

    React.useEffect(() => {
        if ((filters.q ?? '') === q) {
            return;
        }

        const id = window.setTimeout(() => setFilter('q', q), 300);

        return () => window.clearTimeout(id);
    }, [q, filters.q]);

    return (
        <>
            <Head title="Channel health · Admin" />
            <PageHeader
                title="Channel health"
                description="Every connected Page, Instagram account and WhatsApp number across all tenants. Broken connections first."
            />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {TYPES.map((t) => {
                    const s = summary[t] ?? {
                        total: 0,
                        healthy: 0,
                        at_risk: 0,
                        broken: 0,
                    };

                    return (
                        <div
                            key={t}
                            className="flex flex-col gap-3 rounded-lg border border-default bg-surface p-4 shadow-xs"
                        >
                            <span className="flex items-center gap-2">
                                <ChannelIcon
                                    channel={
                                        t === 'fb_comments' ? 'facebook' : t
                                    }
                                    size={20}
                                />
                                <span className="text-label text-primary">
                                    {CHANNEL_NAMES[t]}
                                </span>
                            </span>
                            <span className="text-h2 text-primary tabular">
                                {num(s.total)}
                            </span>
                            <span className="flex flex-wrap gap-1.5">
                                <Badge tone="success" size="sm">
                                    {num(s.healthy)} healthy
                                </Badge>
                                <Badge tone="warning" size="sm">
                                    {num(s.at_risk)} at risk
                                </Badge>
                                <Badge tone="danger" size="sm">
                                    {num(s.broken)} broken
                                </Badge>
                            </span>
                        </div>
                    );
                })}
            </div>

            <Tabs value={health} onValueChange={(v) => setFilter('health', v)}>
                <TabsList>
                    <TabsTrigger value="broken" count={num(counts.broken)}>
                        Broken
                    </TabsTrigger>
                    <TabsTrigger value="at_risk" count={num(counts.at_risk)}>
                        At risk
                    </TabsTrigger>
                    <TabsTrigger value="healthy" count={num(counts.healthy)}>
                        Healthy
                    </TabsTrigger>
                    <TabsTrigger value="all" count={num(counts.all)}>
                        All
                    </TabsTrigger>
                </TabsList>
            </Tabs>

            <div className="flex flex-wrap items-center gap-2">
                <SearchInput
                    size="sm"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onClear={() => setQ('')}
                    placeholder="Tenant, Page ID, IG ID, phone number ID"
                    containerClassName="w-full max-w-[364px]"
                    aria-label="Search channels"
                />
                <Select
                    value={filters.type ?? 'any'}
                    onValueChange={(v) => setFilter('type', v)}
                >
                    <SelectTrigger
                        size="sm"
                        className="w-[180px]"
                        aria-label="Channel"
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="any">Channel: Any</SelectItem>
                        {TYPES.map((t) => (
                            <SelectItem key={t} value={t}>
                                Channel: {CHANNEL_NAMES[t]}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {channels.length === 0 ? (
                <EmptyState
                    icon={<CheckCircle2 />}
                    tone="success"
                    title={
                        health === 'broken'
                            ? 'No broken connections'
                            : 'No channels here'
                    }
                    description="Nothing needs attention in this view."
                />
            ) : (
                <TableContainer>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Tenant · connection</TableHead>
                                <TableHead>Token</TableHead>
                                <TableHead>Webhook</TableHead>
                                <TableHead>Last event</TableHead>
                                <TableHead align="end">Err 24h</TableHead>
                                <TableHead>Risk detail</TableHead>
                                <TableHead>Health</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {channels.map((c) => (
                                <TableRow key={c.id}>
                                    <TableCell>
                                        <span className="flex items-center gap-3">
                                            <ChannelIcon
                                                channel={
                                                    c.type === 'fb_comments'
                                                        ? 'facebook'
                                                        : c.type
                                                }
                                                size={20}
                                                title={CHANNEL_NAMES[c.type]}
                                            />
                                            <span className="flex min-w-0 flex-col">
                                                {c.workspace ? (
                                                    <Link
                                                        href={
                                                            tenantShow(
                                                                c.workspace.id,
                                                            ).url
                                                        }
                                                        className="truncate text-label text-primary hover:text-link"
                                                    >
                                                        {c.workspace.name}
                                                    </Link>
                                                ) : (
                                                    <span className="text-label text-primary">
                                                        —
                                                    </span>
                                                )}
                                                <span className="truncate text-caption text-secondary">
                                                    {c.name} ·{' '}
                                                    <span className="font-mono-id">
                                                        {c.external_id}
                                                    </span>
                                                </span>
                                            </span>
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        <Badge
                                            tone={
                                                c.token_status === 'valid'
                                                    ? 'success'
                                                    : c.token_status ===
                                                        'expiring'
                                                      ? 'warning'
                                                      : 'danger'
                                            }
                                            size="sm"
                                        >
                                            {c.token_status === 'valid'
                                                ? 'Valid'
                                                : c.token_status === 'expiring'
                                                  ? 'Expiring'
                                                  : 'Expired'}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        <Badge
                                            tone={
                                                c.webhook_subscribed
                                                    ? 'success'
                                                    : 'warning'
                                            }
                                            size="sm"
                                        >
                                            {c.webhook_subscribed
                                                ? 'Subscribed'
                                                : 'Not subscribed'}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="whitespace-nowrap text-secondary">
                                        {relative(c.last_event_at)}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {pct(c.error_rate_24h)}
                                    </TableCell>
                                    <TableCell className="max-w-[280px] text-body-sm text-secondary">
                                        <span className="line-clamp-2">
                                            {riskDetail(c)}
                                        </span>
                                    </TableCell>
                                    <TableCell>
                                        <HealthChip health={c.health} />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
        </>
    );
}
