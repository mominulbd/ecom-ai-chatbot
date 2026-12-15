/**
 * Admin → System health building blocks (Figma 19 Admin Console · System health 37:48872 / 37:49542):
 * service status cards, 90-day uptime bar, third-party dependency list, queue table, LLM providers,
 * incident timeline. UI-kit components + design tokens only; reuses the admin HealthChip/Sparkline.
 */
import {
    BarChart3,
    Bug,
    ExternalLink,
    Globe,
    Layers,
    Sparkles,
} from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Tooltip } from '@/components/ui/tooltip';
import { date, num } from '@/components/workspace/admin/format';
import { HealthChip, Sparkline } from '@/components/workspace/admin/ui';
import type { SparkTone } from '@/components/workspace/admin/ui';
import { cn } from '@/lib/utils';
import type {
    Dependency,
    Fallback,
    HealthHistory,
    HealthLinks,
    HealthState,
    IncidentUpdate,
    LlmProvider,
    QueueRow,
    ServiceCheck,
} from './types';

/* ------------------------------------------------------------------ Helpers */

const SPARK: Record<HealthState, SparkTone> = {
    healthy: 'success',
    degraded: 'warning',
    broken: 'danger',
    unknown: 'info',
};

const BORDER: Record<HealthState, string> = {
    healthy: 'border-default',
    unknown: 'border-default',
    degraded: 'border-warning',
    broken: 'border-danger',
};

/** "14:05" in the platform timezone (Asia/Dhaka). */
export function hm(iso: string): string {
    return new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Dhaka',
    }).format(new Date(iso));
}

export function duration(seconds: number | null): string {
    if (seconds === null) {
        return '—';
    }

    if (seconds < 60) {
        return `${seconds} s`;
    }

    if (seconds < 3600) {
        return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
    }

    return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

export function minutes(total: number): string {
    return total < 60
        ? `${total} min`
        : `${Math.floor(total / 60)} h ${total % 60} min`;
}

/** Card with the Figma 16/24 semibold title row (radius 12, padding 20, Elevation/xs). */
export function SectionCard({
    title,
    action,
    children,
    className,
    id,
}: {
    title: React.ReactNode;
    action?: React.ReactNode;
    children: React.ReactNode;
    className?: string;
    id?: string;
}) {
    return (
        <Card
            id={id}
            elevation="xs"
            className={cn('flex min-w-0 flex-col gap-3 p-5', className)}
        >
            <div className="flex min-h-6 items-center gap-2">
                <h2 className="min-w-0 flex-1 truncate text-title text-primary">
                    {title}
                </h2>
                {action ? (
                    <div className="flex shrink-0 items-center gap-2">
                        {action}
                    </div>
                ) : null}
            </div>
            {children}
        </Card>
    );
}

/* ------------------------------------------------------------ Service cards */

export function ServiceCard({ service }: { service: ServiceCheck }) {
    return (
        <div
            className={cn(
                'flex min-w-0 flex-col gap-2 rounded-lg border bg-surface p-3.5 shadow-xs',
                BORDER[service.status],
            )}
        >
            <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 text-label text-primary">
                    {service.name}
                </span>
                <HealthChip health={service.status} />
            </div>
            <div className="flex items-end gap-2">
                <Tooltip content={service.detail}>
                    <div className="flex min-w-0 flex-col">
                        <span className="truncate text-title text-primary tabular">
                            {service.metric}
                        </span>
                        <span className="truncate text-caption text-secondary tabular">
                            {service.uptime_30d === null
                                ? service.detail
                                : `uptime 30d ${service.uptime_30d.toFixed(2)}%`}
                        </span>
                    </div>
                </Tooltip>
                <span className="min-w-0 flex-1" />
                {service.spark.length > 1 ? (
                    <Sparkline
                        values={service.spark}
                        tone={SPARK[service.status]}
                        className="h-6 w-20"
                    />
                ) : (
                    <span
                        className="mb-3 h-px w-20 shrink-0 border-t border-dashed border-default"
                        aria-hidden
                    />
                )}
            </div>
        </div>
    );
}

export function ServiceGrid({ services }: { services: ServiceCheck[] }) {
    return (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {services.map((s) => (
                <ServiceCard key={s.key} service={s} />
            ))}
        </div>
    );
}

/* ------------------------------------------------------------- Uptime card */

const DAY_TONE: Record<string, string> = {
    ok: 'bg-success',
    minor: 'bg-warning',
    major: 'bg-danger',
    none: 'bg-muted',
};

const DAY_LABEL: Record<string, string> = {
    ok: 'Operational',
    minor: 'Minor degradation',
    major: 'Major outage',
    none: 'No data',
};

export function UptimeCard({
    history,
    fallback,
}: {
    history: HealthHistory;
    fallback: Fallback;
}) {
    const minor = history.days.filter((d) => d.state === 'minor').length;
    const major = history.days.filter((d) => d.state === 'major').length;

    return (
        <SectionCard title="Uptime · last 90 days">
            <div
                className="flex h-6 items-stretch gap-0.5"
                role="img"
                aria-label={`Platform uptime, last 90 days: ${history.overall === null ? 'no data' : `${history.overall}%`}`}
            >
                {history.days.map((d) => (
                    <Tooltip
                        key={d.date}
                        content={`${date(d.date)} · ${DAY_LABEL[d.state]}${d.uptime === null ? '' : ` · ${d.uptime.toFixed(2)}%`}`}
                    >
                        <span
                            className={cn(
                                'min-w-0 flex-1 rounded-[2px]',
                                DAY_TONE[d.state],
                            )}
                        />
                    </Tooltip>
                ))}
            </div>
            <div className="flex justify-between gap-3 text-caption text-secondary tabular">
                <span>90 days ago</span>
                <span className="text-center">
                    {history.overall === null
                        ? 'Collecting samples from the scheduler'
                        : `${history.overall.toFixed(2)}% overall`}
                    {` · ${num(history.incidents)} incident${history.incidents === 1 ? '' : 's'}`}
                    {major > 0 ? ` · ${major} major` : ''}
                    {minor > 0 ? ` · ${minor} minor` : ''}
                </span>
                <span>Today</span>
            </div>
            <FallbackNote fallback={fallback} />
        </SectionCard>
    );
}

export function FallbackNote({ fallback }: { fallback: Fallback }) {
    if (!fallback) {
        return (
            <div className="flex items-start gap-3 rounded-md bg-accent-subtle px-4 py-3">
                <Sparkles className="mt-0.5 size-5 shrink-0 text-accent" />
                <div className="flex flex-col gap-0.5">
                    <p className="text-label-lg text-accent-text">
                        No LLM provider configured
                    </p>
                    <p className="text-body-sm text-primary">
                        Add an API key (OPENAI_API_KEY, ANTHROPIC_API_KEY …) so
                        AI replies can run.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex items-start gap-3 rounded-md bg-accent-subtle px-4 py-3">
            <Sparkles className="mt-0.5 size-5 shrink-0 text-accent" />
            <div className="flex flex-col gap-0.5">
                <p className="text-label-lg text-accent-text">
                    {fallback.active
                        ? `LLM failover active · ${fallback.provider ?? 'secondary model'} serving ${fallback.serving_pct}% of traffic`
                        : `Primary model ${fallback.primary} serving all AI traffic`}
                </p>
                <p className="text-body-sm text-primary">
                    Fallback order: {fallback.chain.join(' → ')}
                    {fallback.chain.length < 2
                        ? ' · no secondary provider configured'
                        : ''}
                </p>
            </div>
        </div>
    );
}

/* ---------------------------------------------------- Third-party dependencies */

export function DependenciesCard({
    dependencies,
}: {
    dependencies: Dependency[];
}) {
    return (
        <SectionCard title="Third-party dependencies" className="gap-0">
            <ul className="mt-1 flex flex-col">
                {dependencies.map((d) => (
                    <li
                        key={d.key}
                        className="flex h-[37px] items-center justify-between gap-3 border-b border-subtle"
                    >
                        <Tooltip content={d.detail}>
                            <span className="min-w-0 truncate text-body-sm text-primary">
                                {d.name}
                            </span>
                        </Tooltip>
                        <HealthChip health={d.status} />
                    </li>
                ))}
            </ul>
        </SectionCard>
    );
}

/* ---------------------------------------------------------- Observability */

export function LinksCard({ links }: { links: HealthLinks }) {
    const items = [
        {
            key: 'grafana',
            label: 'Grafana dashboards',
            icon: BarChart3,
            href: links.grafana,
        },
        {
            key: 'sentry',
            label: 'Sentry errors',
            icon: Bug,
            href: links.sentry,
        },
        {
            key: 'horizon',
            label: 'Horizon (queues)',
            icon: Layers,
            href: links.horizon,
        },
        {
            key: 'status',
            label: 'Public status page',
            icon: Globe,
            href: links.status_page,
        },
    ];

    return (
        <SectionCard title="Observability" className="gap-1">
            <ul className="flex flex-col">
                {items.map(({ key, label, icon: Icon, href }) => (
                    <li
                        key={key}
                        className="border-b border-subtle last:border-b-0"
                    >
                        {href ? (
                            <a
                                href={href}
                                target="_blank"
                                rel="noreferrer"
                                className="flex h-10 items-center gap-3 rounded-sm text-body-sm text-primary outline-none hover:text-link focus-visible:shadow-focus"
                            >
                                <Icon className="size-4 text-secondary" />
                                <span className="flex-1">{label}</span>
                                <ExternalLink className="size-4 text-tertiary" />
                            </a>
                        ) : (
                            <span className="flex h-10 items-center gap-3 text-body-sm text-tertiary">
                                <Icon className="size-4" />
                                <span className="flex-1">{label}</span>
                                <span className="text-caption">
                                    Not configured
                                </span>
                            </span>
                        )}
                    </li>
                ))}
            </ul>
        </SectionCard>
    );
}

/* ------------------------------------------------------------- Queues */

export function QueuesCard({ queues }: { queues: QueueRow[] }) {
    return (
        <SectionCard title="Queues (Horizon)">
            {queues.length === 0 ? (
                <EmptyState
                    size="sm"
                    icon={<Layers />}
                    title="Queue metrics unavailable"
                    description="Redis could not be reached, so queue sizes are unknown."
                />
            ) : (
                <TableContainer>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Queue</TableHead>
                                <TableHead align="end">Depth</TableHead>
                                <TableHead align="end">Wait</TableHead>
                                <TableHead align="end">Failed 1 h</TableHead>
                                <TableHead align="end">Failed 24 h</TableHead>
                                <TableHead align="end">Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {queues.map((q) => (
                                <TableRow key={q.name}>
                                    <TableCell className="font-mono-id">
                                        {q.name}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {q.depth === null ? '—' : num(q.depth)}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {duration(q.wait_seconds)}
                                    </TableCell>
                                    <TableCell
                                        align="end"
                                        className={cn(
                                            'tabular',
                                            q.failed_1h > 0 &&
                                                'text-danger-text',
                                        )}
                                    >
                                        {num(q.failed_1h)}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {num(q.failed_24h)}
                                    </TableCell>
                                    <TableCell align="end">
                                        <HealthChip health={q.status} />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
        </SectionCard>
    );
}

/* ---------------------------------------------------------- LLM providers */

export function ProvidersCard({ providers }: { providers: LlmProvider[] }) {
    return (
        <SectionCard title="LLM providers · last hour">
            {providers.length === 0 ? (
                <EmptyState
                    size="sm"
                    icon={<Sparkles />}
                    tone="ai"
                    title="No LLM provider configured"
                    description="AI replies are off until a provider API key is set."
                />
            ) : (
                <TableContainer>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Provider</TableHead>
                                <TableHead align="end">Calls</TableHead>
                                <TableHead align="end">Error rate</TableHead>
                                <TableHead align="end">p95</TableHead>
                                <TableHead align="end">Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {providers.map((p) => (
                                <TableRow key={p.key}>
                                    <TableCell>
                                        <span className="flex items-center gap-2">
                                            <span className="text-label text-primary">
                                                {p.name}
                                            </span>
                                            {p.primary ? (
                                                <Badge tone="brand" size="sm">
                                                    Primary
                                                </Badge>
                                            ) : null}
                                            {!p.configured ? (
                                                <Badge tone="outline" size="sm">
                                                    No key
                                                </Badge>
                                            ) : null}
                                        </span>
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {num(p.calls_1h)}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {p.error_rate === null
                                            ? '—'
                                            : `${p.error_rate}%`}
                                    </TableCell>
                                    <TableCell align="end" className="tabular">
                                        {p.p95_ms === null
                                            ? '—'
                                            : `${(p.p95_ms / 1000).toFixed(1)} s`}
                                    </TableCell>
                                    <TableCell align="end">
                                        <HealthChip health={p.status} />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
        </SectionCard>
    );
}

/* -------------------------------------------------------- Incident timeline */

const KIND_LABEL: Record<IncidentUpdate['kind'], string> = {
    detected: 'Detected',
    update: 'Update',
    banner: 'Tenant banner',
    resolved: 'Resolved',
};

export function Timeline({ updates }: { updates: IncidentUpdate[] }) {
    return (
        <ol className="flex flex-col">
            {updates.map((u) => (
                <li key={u.id} className="flex items-start gap-3 py-2">
                    <time
                        dateTime={u.created_at}
                        className="font-mono-id text-label-sm text-secondary"
                    >
                        {hm(u.created_at)}
                    </time>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="text-label text-primary">
                            {KIND_LABEL[u.kind] ?? u.kind}
                            {u.user ? (
                                <span className="font-normal text-tertiary">
                                    {` · ${u.user}`}
                                </span>
                            ) : null}
                        </span>
                        <p className="text-body-sm break-words text-secondary">
                            {u.body}
                        </p>
                    </div>
                </li>
            ))}
        </ol>
    );
}
