import { Head, Link, router } from '@inertiajs/react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChannelIcon } from '@/components/ui/channel-icon';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
    CHANNEL_NAMES,
    num,
    relative,
} from '@/components/workspace/admin/format';
import { Panel, ShareRow, setFilter } from '@/components/workspace/admin/ui';
import { useAdminAccess } from '@/hooks/use-admin-access';
import { retry } from '@/routes/admin/delivery';
import { show as tenantShow } from '@/routes/admin/tenants';

type Group = {
    channel_type: string;
    error_code: string;
    count: number;
    tenants: number;
    last_at: string | null;
    title: string;
    explanation: string;
    advice:
        | 'auto_retry'
        | 'dont_retry'
        | 'template_only'
        | 'human_agent'
        | 'notify_tenant'
        | 'manual_check';
    retryable: boolean;
};

type Props = {
    range: '24h' | '7d' | '30d';
    groups: Group[];
    by_channel: Record<string, number>;
    top_tenants: { id: string; name: string; count: number }[];
    total: number;
};

const ADVICE: Record<Group['advice'], { label: string; tone: BadgeTone }> = {
    auto_retry: { label: 'Safe to retry', tone: 'success' },
    dont_retry: { label: "Don't retry", tone: 'danger' },
    template_only: { label: 'Template only', tone: 'warning' },
    human_agent: { label: 'Human agent tag', tone: 'info' },
    notify_tenant: { label: 'Notify tenant', tone: 'warning' },
    manual_check: { label: 'Check manually', tone: 'neutral' },
};

const RANGE_LABEL = { '24h': '24h', '7d': '7 days', '30d': '30 days' } as const;

/** Admin console · Outbound delivery failures (Figma 36:45592). Message content is never shown. */
export default function AdminDeliveryFailures({
    range,
    groups,
    by_channel,
    top_tenants,
    total,
}: Props) {
    const maxChannel = Math.max(1, ...Object.values(by_channel).map(Number));
    const canRetry = useAdminAccess().canEdit('delivery');

    return (
        <>
            <Head title="Delivery failures · Admin" />
            <PageHeader
                title="Delivery failures"
                description="Failed outbound sends across all tenants, grouped by channel error code, with what each code means and what to do."
                actions={
                    <SegmentedControl
                        label="Range"
                        value={range}
                        onValueChange={(v) =>
                            setFilter('range', v === '24h' ? null : v)
                        }
                        options={[
                            { value: '24h', label: '24h' },
                            { value: '7d', label: '7d' },
                            { value: '30d', label: '30d' },
                        ]}
                    />
                }
            />

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_364px]">
                <div className="flex min-w-0 flex-col gap-3">
                    {groups.length === 0 ? (
                        <EmptyState
                            tone="success"
                            icon={<CheckCircle2 />}
                            title="No failed sends"
                            description={`Every outbound message in the last ${RANGE_LABEL[range]} was delivered or is still pending.`}
                        />
                    ) : (
                        groups.map((g) => (
                            <article
                                key={`${g.channel_type}-${g.error_code}`}
                                className="flex flex-col gap-3 rounded-lg border border-default bg-surface p-4 shadow-xs sm:flex-row sm:items-start"
                            >
                                <div className="flex min-w-0 flex-1 gap-3">
                                    <ChannelIcon
                                        channel={
                                            g.channel_type === 'fb_comments'
                                                ? 'facebook'
                                                : g.channel_type
                                        }
                                        size={24}
                                        title={CHANNEL_NAMES[g.channel_type]}
                                    />
                                    <div className="flex min-w-0 flex-col gap-1">
                                        <span className="flex flex-wrap items-center gap-2">
                                            <span className="font-mono-id text-label text-primary">
                                                {CHANNEL_NAMES[g.channel_type]}{' '}
                                                · {g.error_code}
                                            </span>
                                            <Badge
                                                tone={ADVICE[g.advice].tone}
                                                size="sm"
                                            >
                                                {ADVICE[g.advice].label}
                                            </Badge>
                                        </span>
                                        <span className="text-label text-primary">
                                            {g.title}
                                        </span>
                                        <span className="text-body-sm text-secondary">
                                            {g.explanation}
                                        </span>
                                        <span className="text-caption text-tertiary">
                                            {num(g.tenants)} tenant
                                            {g.tenants === 1 ? '' : 's'} · last{' '}
                                            {relative(g.last_at)}
                                        </span>
                                    </div>
                                </div>
                                <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                                    <span className="flex items-baseline gap-1">
                                        <span className="text-h3 text-primary tabular">
                                            {num(g.count)}
                                        </span>
                                        <span className="text-caption text-secondary">
                                            failures · {RANGE_LABEL[range]}
                                        </span>
                                    </span>
                                    {g.retryable && canRetry ? (
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            leadingIcon={<RotateCcw />}
                                            onClick={() =>
                                                router.post(
                                                    retry().url,
                                                    {
                                                        channel_type:
                                                            g.channel_type,
                                                        error_code:
                                                            g.error_code,
                                                    },
                                                    { preserveScroll: true },
                                                )
                                            }
                                        >
                                            Retry last 24h
                                        </Button>
                                    ) : null}
                                </div>
                            </article>
                        ))
                    )}
                </div>

                <div className="flex min-w-0 flex-col gap-4">
                    <Panel
                        title="By channel"
                        description={`${num(total)} failed sends · ${RANGE_LABEL[range]}`}
                    >
                        {Object.keys(by_channel).length ? (
                            Object.entries(by_channel).map(([type, n]) => (
                                <ShareRow
                                    key={type}
                                    label={CHANNEL_NAMES[type] ?? type}
                                    value={num(Number(n))}
                                    share={(Number(n) / maxChannel) * 100}
                                />
                            ))
                        ) : (
                            <p className="text-body-sm text-secondary">
                                No failures.
                            </p>
                        )}
                    </Panel>
                    <Panel title="Top affected tenants">
                        {top_tenants.length ? (
                            <ul className="flex flex-col gap-3">
                                {top_tenants.map((t) => (
                                    <li
                                        key={t.id}
                                        className="flex items-center justify-between gap-3"
                                    >
                                        <Link
                                            href={tenantShow(t.id).url}
                                            className="truncate text-label text-primary hover:text-link"
                                        >
                                            {t.name}
                                        </Link>
                                        <span className="text-label text-secondary tabular">
                                            {num(t.count)}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="text-body-sm text-secondary">
                                No tenant affected.
                            </p>
                        )}
                    </Panel>
                </div>
            </div>
        </>
    );
}
