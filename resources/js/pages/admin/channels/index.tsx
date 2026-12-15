import { Head, Link } from '@inertiajs/react';
import { Bell, CheckCircle2, RefreshCw, Zap } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChannelIcon } from '@/components/ui/channel-icon';
import { Checkbox } from '@/components/ui/checkbox';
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
import type {
    ActionTarget,
    ChannelActionItem,
} from '@/components/workspace/admin/channel-actions';
import {
    ChannelActionDialog,
    ChannelBulkBar,
    ChannelInsight,
    ChannelRowActions,
    channelIconKind,
    notifyCoolingDown,
    useRecheck,
} from '@/components/workspace/admin/channel-actions';
import {
    CHANNEL_NAMES,
    PLAN_NAMES,
    date,
    num,
    pct,
    relative,
} from '@/components/workspace/admin/format';
import { HealthChip, setFilter } from '@/components/workspace/admin/ui';
import { cn } from '@/lib/utils';
import { show as tenantShow } from '@/routes/admin/tenants';

type Summary = Record<
    string,
    { total: number; healthy: number; at_risk: number; broken: number }
>;

type Props = {
    filters: {
        q?: string;
        type?: string;
        health?: string;
        issue?: string;
        plan?: string;
    };
    summary: Summary;
    counts: { broken: number; at_risk: number; healthy: number; all: number };
    health: 'broken' | 'at_risk' | 'healthy' | 'all';
    channels: ChannelActionItem[];
    broken_ids: string[];
    reauth: { count: number; today: number; ids: string[]; notifiable: number };
};

/** Summary cards (Figma: Messenger incl. FB comments, Instagram, WhatsApp, TikTok). */
const CARD_TYPES = ['messenger', 'instagram', 'whatsapp', 'tiktok'] as const;
const FILTER_TYPES = [
    'messenger',
    'fb_comments',
    'instagram',
    'whatsapp',
    'tiktok',
] as const;
const ISSUES: Record<string, string> = {
    needs_reauth: 'Needs reconnect',
    webhook_missing: 'Webhook missing',
    errors: 'Send errors',
    quality: 'WhatsApp quality',
};

function tokenText(c: ChannelActionItem): { text: string; danger: boolean } {
    if (c.status === 'needs_reauth') {
        return { text: 'Expired (reconnect)', danger: true };
    }

    if (c.token_status === 'expired') {
        return { text: 'Expired', danger: true };
    }

    if (c.token_status === 'expiring') {
        return { text: `Expires ${date(c.token_expires_at)}`, danger: false };
    }

    return { text: 'Valid', danger: false };
}

function webhookText(c: ChannelActionItem): { text: string; danger: boolean } {
    if (c.status === 'needs_reauth') {
        return { text: '—', danger: true };
    }

    if (!c.webhook_subscribed) {
        return {
            text:
                c.issue === 'webhook_missing'
                    ? 'Missing messages field'
                    : 'Not subscribed',
            danger: true,
        };
    }

    return { text: 'Subscribed', danger: false };
}

function riskDetail(c: ChannelActionItem): string {
    if (c.status === 'needs_reauth') {
        return 'Reconnect needed';
    }

    if (c.status === 'error') {
        return c.last_error ?? 'Channel reported an error';
    }

    if (!c.webhook_subscribed) {
        return 'Webhook subscription missing — no new messages arrive';
    }

    if (
        c.type === 'whatsapp' &&
        c.quality_rating &&
        c.quality_rating !== 'GREEN' &&
        c.quality_rating !== 'UNKNOWN'
    ) {
        return `Quality ${c.quality_rating === 'RED' ? 'LOW' : 'MEDIUM'}${c.messaging_tier ? ` · ${c.messaging_tier}` : ''}`;
    }

    if (c.token_status !== 'valid') {
        return `Token ${c.token_status === 'expired' ? 'expired' : 'expires'} ${date(c.token_expires_at)}`;
    }

    if ((c.error_rate_24h ?? 0) >= 1) {
        return `${pct(c.error_rate_24h)} send errors in the last 24 h`;
    }

    if (c.issue === 'missing_permissions') {
        return 'Permissions missing';
    }

    return c.last_error ?? '—';
}

function subId(c: ChannelActionItem): string {
    if (c.type === 'whatsapp') {
        return `PNID ${c.external_id}`;
    }

    if (c.type === 'instagram') {
        return `IG ${c.external_id}`;
    }

    if (c.type === 'tiktok') {
        return `TikTok ${c.external_id}`;
    }

    return `Page ${c.external_id}`;
}

/** Admin console · Meta & TikTok channel health (Figma 36:44076) with support actions. Never shows tokens. */
export default function AdminChannels({
    filters,
    summary,
    counts,
    health,
    channels,
    broken_ids,
    reauth,
}: Props) {
    const [q, setQ] = React.useState(filters.q ?? '');
    const [selected, setSelected] = React.useState<Set<string>>(new Set());
    const [target, setTarget] = React.useState<ActionTarget | null>(null);
    const [runRecheck, rechecking] = useRecheck();

    React.useEffect(() => {
        if ((filters.q ?? '') === q) {
            return;
        }

        const id = window.setTimeout(() => setFilter('q', q), 300);

        return () => window.clearTimeout(id);
    }, [q, filters.q]);

    // Drop selections that left the list after a reload / filter change.
    React.useEffect(() => {
        setSelected((prev) => {
            const ids = new Set(channels.map((c) => c.id));
            const next = new Set([...prev].filter((id) => ids.has(id)));

            return next.size === prev.size ? prev : next;
        });
    }, [channels]);

    const selectedItems = channels.filter((c) => selected.has(c.id));
    const allChecked =
        channels.length > 0 && selected.size === channels.length
            ? true
            : selected.size > 0
              ? 'indeterminate'
              : false;
    const toggle = (id: string, on: boolean) =>
        setSelected((prev) => {
            const next = new Set(prev);

            if (on) {
                next.add(id);
            } else {
                next.delete(id);
            }

            return next;
        });

    /** Header / insight actions act on ids the server computed (all broken, all needs-reconnect). */
    const byIds = (ids: string[]): ChannelActionItem[] => {
        const known = new Map(channels.map((c) => [c.id, c]));

        return ids.map(
            (id) =>
                known.get(id) ??
                ({
                    id,
                    type: 'messenger',
                    name: 'Channel',
                    external_id: '',
                    username: null,
                    status: 'error',
                    health: 'broken',
                    token_status: 'valid',
                    token_expires_at: null,
                    webhook_subscribed: false,
                    last_event_at: null,
                    last_error: null,
                    last_error_at: null,
                    error_rate_24h: null,
                } satisfies ChannelActionItem),
        );
    };

    const reauthTitle =
        reauth.today > 0
            ? `${num(reauth.today)} ${reauth.today === 1 ? 'token' : 'tokens'} broke today and need a reconnect`
            : `${num(reauth.count)} ${reauth.count === 1 ? 'channel needs' : 'channels need'} the owner to reconnect`;

    return (
        <>
            <Head title="Channel health · Admin" />
            <PageHeader
                title="Meta & TikTok channel health"
                description="Every connection across tenants: token (debug_token), webhook subscription (subscribed_apps), last event, error rate, WhatsApp quality and tier."
                actions={
                    <>
                        <Button
                            variant="secondary"
                            leadingIcon={<Zap />}
                            disabled={broken_ids.length === 0}
                            onClick={() =>
                                setTarget({
                                    action: 'resubscribe',
                                    channels: byIds(broken_ids),
                                })
                            }
                        >
                            Resubscribe all broken
                        </Button>
                        <Button
                            leadingIcon={<Bell />}
                            disabled={broken_ids.length === 0}
                            onClick={() =>
                                setTarget({
                                    action: 'notify',
                                    channels: byIds(broken_ids),
                                })
                            }
                        >
                            Notify affected tenants
                        </Button>
                    </>
                }
            />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {CARD_TYPES.map((t) => {
                    const s = summary[t] ?? {
                        total: 0,
                        healthy: 0,
                        at_risk: 0,
                        broken: 0,
                    };

                    return (
                        <button
                            type="button"
                            key={t}
                            onClick={() =>
                                setFilter('type', filters.type === t ? null : t)
                            }
                            aria-pressed={filters.type === t}
                            className={cn(
                                'flex flex-col gap-3 rounded-lg border bg-surface p-4 text-start shadow-xs transition-colors hover:bg-hover focus-visible:shadow-focus focus-visible:outline-none',
                                filters.type === t
                                    ? 'border-focus'
                                    : 'border-default',
                            )}
                        >
                            <span className="flex items-center gap-2">
                                <ChannelIcon channel={t} size={20} />
                                <span className="flex-1 text-title text-primary">
                                    {CHANNEL_NAMES[t]}
                                </span>
                                <span className="text-body-sm text-secondary tabular">
                                    {num(s.total)}
                                </span>
                            </span>
                            <span className="flex flex-wrap gap-1.5">
                                <Badge tone="success" size="sm">
                                    {num(s.healthy)} healthy
                                </Badge>
                                <Badge tone="warning" size="sm">
                                    {num(s.at_risk)} at risk
                                </Badge>
                                <Badge
                                    tone={s.broken > 0 ? 'danger' : 'neutral'}
                                    size="sm"
                                >
                                    {num(s.broken)} broken
                                </Badge>
                            </span>
                        </button>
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
                    placeholder="Tenant, Page ID, IG ID, WABA ID, phone number ID"
                    containerClassName="w-full max-w-[280px]"
                    aria-label="Search channels"
                />
                <Select
                    value={filters.type ?? 'any'}
                    onValueChange={(v) => setFilter('type', v)}
                >
                    <SelectTrigger
                        size="sm"
                        className="w-[150px]"
                        aria-label="Channel"
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="any">Channel: All</SelectItem>
                        {FILTER_TYPES.map((t) => (
                            <SelectItem key={t} value={t}>
                                Channel: {CHANNEL_NAMES[t]}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Select
                    value={filters.issue ?? 'any'}
                    onValueChange={(v) => setFilter('issue', v)}
                >
                    <SelectTrigger
                        size="sm"
                        className="w-[180px]"
                        aria-label="Issue"
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="any">Issue: Any</SelectItem>
                        {Object.entries(ISSUES).map(([k, label]) => (
                            <SelectItem key={k} value={k}>
                                Issue: {label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Select
                    value={filters.plan ?? 'any'}
                    onValueChange={(v) => setFilter('plan', v)}
                >
                    <SelectTrigger
                        size="sm"
                        className="w-[150px]"
                        aria-label="Plan"
                    >
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="any">Plan: Any</SelectItem>
                        {Object.entries(PLAN_NAMES).map(([k, label]) => (
                            <SelectItem key={k} value={k}>
                                Plan: {label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <span className="ms-auto text-caption text-secondary">
                    Alerts fire at 15 min of webhook failures (Meta unsubscribes
                    after 1 h)
                </span>
            </div>

            <ChannelBulkBar
                selected={selectedItems}
                onAction={setTarget}
                onClear={() => setSelected(new Set())}
            />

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
                                <TableHead className="w-10">
                                    <Checkbox
                                        aria-label="Select all channels"
                                        checked={allChecked}
                                        onCheckedChange={(v) =>
                                            setSelected(
                                                v === true
                                                    ? new Set(
                                                          channels.map(
                                                              (c) => c.id,
                                                          ),
                                                      )
                                                    : new Set(),
                                            )
                                        }
                                    />
                                </TableHead>
                                <TableHead>Tenant · connection</TableHead>
                                <TableHead>Token</TableHead>
                                <TableHead>Webhook</TableHead>
                                <TableHead>Last event</TableHead>
                                <TableHead align="end">Err 24h</TableHead>
                                <TableHead>Risk detail</TableHead>
                                <TableHead>Health</TableHead>
                                <TableHead align="end">
                                    <span className="sr-only">Actions</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {channels.map((c) => {
                                const token = tokenText(c);
                                const webhook = webhookText(c);
                                const errRate = c.error_rate_24h ?? null;

                                return (
                                    <TableRow
                                        key={c.id}
                                        data-state={
                                            selected.has(c.id)
                                                ? 'selected'
                                                : undefined
                                        }
                                    >
                                        <TableCell>
                                            <Checkbox
                                                aria-label={`Select ${c.name}`}
                                                checked={selected.has(c.id)}
                                                onCheckedChange={(v) =>
                                                    toggle(c.id, v === true)
                                                }
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <span className="flex items-center gap-3">
                                                <ChannelIcon
                                                    channel={channelIconKind(
                                                        c.type,
                                                    )}
                                                    size={20}
                                                    title={
                                                        CHANNEL_NAMES[c.type]
                                                    }
                                                />
                                                <span className="flex min-w-0 flex-col">
                                                    {c.workspace ? (
                                                        <Link
                                                            href={
                                                                tenantShow(
                                                                    c.workspace
                                                                        .id,
                                                                    {
                                                                        query: {
                                                                            tab: 'channels',
                                                                        },
                                                                    },
                                                                ).url
                                                            }
                                                            className="truncate text-label text-primary hover:text-link"
                                                        >
                                                            {c.workspace.name}
                                                        </Link>
                                                    ) : (
                                                        <span className="text-label text-primary">
                                                            {c.name}
                                                        </span>
                                                    )}
                                                    <span className="truncate font-mono-id text-caption text-secondary">
                                                        {subId(c)}
                                                    </span>
                                                </span>
                                            </span>
                                        </TableCell>
                                        <TableCell
                                            className={cn(
                                                'max-w-[140px]',
                                                token.danger
                                                    ? 'text-danger-text'
                                                    : 'text-primary',
                                            )}
                                        >
                                            {token.text}
                                        </TableCell>
                                        <TableCell
                                            className={cn(
                                                'max-w-[140px]',
                                                webhook.danger
                                                    ? 'text-danger-text'
                                                    : 'text-primary',
                                            )}
                                        >
                                            {webhook.text}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap text-secondary">
                                            {relative(c.last_event_at)}
                                        </TableCell>
                                        <TableCell
                                            align="end"
                                            className={cn(
                                                'tabular',
                                                errRate !== null && errRate >= 1
                                                    ? 'text-danger-text'
                                                    : 'text-primary',
                                            )}
                                        >
                                            {errRate === null
                                                ? '—'
                                                : pct(errRate)}
                                        </TableCell>
                                        <TableCell className="max-w-[220px] text-body-sm text-primary">
                                            <span className="line-clamp-2">
                                                {riskDetail(c)}
                                            </span>
                                            {notifyCoolingDown(c) ? (
                                                <span className="mt-0.5 flex items-center gap-1 text-caption text-tertiary">
                                                    <Bell
                                                        className="size-3"
                                                        aria-hidden
                                                    />
                                                    Notified{' '}
                                                    {relative(
                                                        c.last_notified_at,
                                                    )}
                                                </span>
                                            ) : null}
                                        </TableCell>
                                        <TableCell>
                                            <span className="flex items-center gap-1.5">
                                                <HealthChip health={c.health} />
                                                {rechecking === c.id ? (
                                                    <RefreshCw
                                                        className="size-3.5 animate-spin text-tertiary"
                                                        aria-label="Re-checking"
                                                    />
                                                ) : null}
                                            </span>
                                        </TableCell>
                                        <TableCell align="end">
                                            <ChannelRowActions
                                                channel={c}
                                                onAction={setTarget}
                                                onRecheck={runRecheck}
                                                rechecking={rechecking === c.id}
                                            />
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            {reauth.count > 0 ? (
                <ChannelInsight
                    title={reauthTitle}
                    body="Owners must reconnect. A Bangla reminder with a one-tap reconnect link usually fixes most of them within 24 h."
                    actionLabel="Send reconnect reminders"
                    disabled={reauth.notifiable === 0}
                    onAction={() =>
                        setTarget({
                            action: 'notify',
                            channels: byIds(reauth.ids),
                        })
                    }
                />
            ) : null}

            <ChannelActionDialog
                target={target}
                onOpenChange={(o) => !o && setTarget(null)}
                onDone={() => setSelected(new Set())}
            />
        </>
    );
}
