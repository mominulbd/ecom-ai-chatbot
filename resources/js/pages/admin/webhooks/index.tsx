import { Head, router } from '@inertiajs/react';
import { CheckCircle2, RotateCcw, Trash2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChannelIcon } from '@/components/ui/channel-icon';
import { EmptyState } from '@/components/ui/empty-state';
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
    TableSelectCell,
    useRowSelection,
} from '@/components/ui/table';
import {
    CHANNEL_NAMES,
    clock,
    date,
    num,
    providerChannel,
} from '@/components/workspace/admin/format';
import type { Paginated } from '@/components/workspace/admin/types';
import {
    PageLinks,
    Panel,
    Sparkline,
    StatCard,
    setFilter,
} from '@/components/workspace/admin/ui';
import { useAdminAccess } from '@/hooks/use-admin-access';
import { batch } from '@/routes/admin/webhooks';

type WebhookEvent = {
    id: string;
    provider: string;
    object: string | null;
    field: string | null;
    status: string;
    attempts: number;
    signature_ok: boolean;
    error: string | null;
    workspace?: { id: string; name: string } | null;
    received_at: string;
    last_attempt_at: string | null;
    processed_at: string | null;
};

type Props = {
    range: 'day' | 'week' | 'month';
    hours: number;
    totals: {
        total: number;
        per_minute: number;
        bad_signature: number;
        failed: number;
        ignored: number;
        p95_lag_sec: number | null;
        backlog: number;
        dlq: number;
    };
    providers: {
        provider: string;
        total: number;
        failed: number;
        p95_lag_sec: number | null;
        trend: number[];
    }[];
    dlq: Paginated<WebhookEvent>;
};

const lag = (s: number | null) => (s === null ? '—' : `${num(s, 1)} s`);

/** Admin console · Webhook monitor (Figma 36:44950). Payloads are never shown. */
export default function AdminWebhooks({
    range,
    totals,
    providers,
    dlq,
}: Props) {
    const ids = dlq.data.map((e) => e.id);
    const selection = useRowSelection(ids);
    const canReplay = useAdminAccess().canEdit('webhooks');
    const send = (action: 'replay' | 'discard') =>
        router.post(
            batch().url,
            { ids: [...selection.selected], action },
            { preserveScroll: true, onSuccess: () => selection.clear() },
        );

    return (
        <>
            <Head title="Webhook monitor · Admin" />
            <PageHeader
                title="Webhook monitor"
                description="Meta webhook ingest across all tenants: throughput, processing lag and the dead-letter queue."
                actions={
                    <SegmentedControl
                        label="Range"
                        value={range}
                        onValueChange={(v) =>
                            setFilter('range', v === 'day' ? null : v)
                        }
                        options={[
                            { value: 'day', label: 'Day' },
                            { value: 'week', label: 'Week' },
                            { value: 'month', label: 'Month' },
                        ]}
                    />
                }
            />

            {totals.dlq > 0 ? (
                <Alert
                    type="error"
                    title={`${num(totals.dlq)} events in the dead-letter queue`}
                    description="These events failed after all retries. Replay them once the cause is fixed, or discard events that can never succeed."
                />
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    label="Events received"
                    value={num(totals.total)}
                    sub={`${num(totals.per_minute, 2)} / min`}
                />
                <StatCard
                    label="p95 processing lag"
                    value={lag(totals.p95_lag_sec)}
                    sub={`backlog ${num(totals.backlog)} waiting > 1 min`}
                    subTone={totals.backlog ? 'warning' : 'neutral'}
                />
                <StatCard
                    label="Bad signatures"
                    value={num(totals.bad_signature)}
                    sub="rejected, never processed"
                    subTone={totals.bad_signature ? 'warning' : 'neutral'}
                />
                <StatCard
                    label="Failed / ignored"
                    value={`${num(totals.failed)} / ${num(totals.ignored)}`}
                    sub={`${num(totals.dlq)} in the dead-letter queue`}
                    subTone={totals.dlq ? 'danger' : 'neutral'}
                />
            </div>

            <Panel
                title="Per-channel lag"
                description="Events per hour, p95 lag between receipt and processing"
            >
                <ul className="grid gap-4 md:grid-cols-3">
                    {providers.map((p) => (
                        <li
                            key={p.provider}
                            className="flex items-center justify-between gap-3 rounded-md border border-subtle p-3"
                        >
                            <span className="flex min-w-0 flex-col gap-1">
                                <span className="flex items-center gap-2 text-label text-primary">
                                    <ChannelIcon
                                        channel={providerChannel(p.provider)}
                                        size={16}
                                    />
                                    {CHANNEL_NAMES[p.provider]}
                                </span>
                                <span className="text-caption text-secondary tabular">
                                    {num(p.total)} events · p95{' '}
                                    {lag(p.p95_lag_sec)}
                                    {p.failed
                                        ? ` · ${num(p.failed)} failed`
                                        : ''}
                                </span>
                            </span>
                            <Sparkline
                                values={p.trend}
                                tone={p.failed ? 'danger' : 'brand'}
                            />
                        </li>
                    ))}
                </ul>
            </Panel>

            <Panel
                title={`Dead-letter queue · ${num(dlq.meta.total)} events`}
                action={
                    canReplay ? (
                        <>
                            <Button
                                size="sm"
                                variant="secondary"
                                leadingIcon={<Trash2 />}
                                disabled={!selection.count}
                                onClick={() => send('discard')}
                            >
                                Discard
                            </Button>
                            <Button
                                size="sm"
                                leadingIcon={<RotateCcw />}
                                disabled={!selection.count}
                                onClick={() => send('replay')}
                            >
                                Replay selected
                            </Button>
                        </>
                    ) : undefined
                }
            >
                {dlq.data.length === 0 ? (
                    <EmptyState
                        size="sm"
                        tone="success"
                        icon={<CheckCircle2 />}
                        title="The dead-letter queue is empty"
                        description="Every webhook event was processed or ignored."
                    />
                ) : (
                    <>
                        <TableContainer>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableSelectCell
                                            as="th"
                                            checked={selection.headerState}
                                            onCheckedChange={
                                                selection.toggleAll
                                            }
                                            label="Select all"
                                        />
                                        <TableHead>Received</TableHead>
                                        <TableHead>Channel · field</TableHead>
                                        <TableHead>Tenant</TableHead>
                                        <TableHead align="end">
                                            Attempts
                                        </TableHead>
                                        <TableHead>Error</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {dlq.data.map((e) => (
                                        <TableRow
                                            key={e.id}
                                            selected={selection.isSelected(
                                                e.id,
                                            )}
                                        >
                                            <TableSelectCell
                                                checked={selection.isSelected(
                                                    e.id,
                                                )}
                                                onCheckedChange={() =>
                                                    selection.toggle(e.id)
                                                }
                                                label="Select event"
                                            />
                                            <TableCell className="font-mono-id text-caption whitespace-nowrap text-secondary">
                                                {date(e.received_at, false)}{' '}
                                                {clock(e.received_at)}
                                            </TableCell>
                                            <TableCell>
                                                <span className="flex items-center gap-2">
                                                    <ChannelIcon
                                                        channel={providerChannel(
                                                            e.provider,
                                                        )}
                                                        size={16}
                                                        title={
                                                            CHANNEL_NAMES[
                                                                e.provider
                                                            ]
                                                        }
                                                    />
                                                    <span className="font-mono-id text-caption text-primary">
                                                        {e.field ??
                                                            e.object ??
                                                            '—'}
                                                    </span>
                                                    {!e.signature_ok ? (
                                                        <Badge
                                                            tone="warning"
                                                            size="sm"
                                                        >
                                                            bad signature
                                                        </Badge>
                                                    ) : null}
                                                </span>
                                            </TableCell>
                                            <TableCell className="text-secondary">
                                                {e.workspace?.name ??
                                                    'Unmatched'}
                                            </TableCell>
                                            <TableCell
                                                align="end"
                                                className="tabular"
                                            >
                                                {num(e.attempts)}
                                            </TableCell>
                                            <TableCell className="max-w-[360px]">
                                                <span className="line-clamp-2 font-mono-id text-caption text-danger-text">
                                                    {e.error ?? '—'}
                                                </span>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                        <PageLinks page={dlq} noun="events" />
                    </>
                )}
            </Panel>
        </>
    );
}
