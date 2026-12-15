import { Head, router } from '@inertiajs/react';
import {
    AlertTriangle,
    BookOpen,
    Check,
    Pencil,
    RefreshCw,
    Send,
} from 'lucide-react';
import * as React from 'react';
import { Alert, AlertAction } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { Switch } from '@/components/ui/switch';
import {
    IncidentDialog,
    PostUpdateDialog,
    ResolveDialog,
} from '@/components/platform/system/incident-dialogs';
import {
    DependenciesCard,
    hm,
    LinksCard,
    minutes,
    ProvidersCard,
    QueuesCard,
    SectionCard,
    ServiceGrid,
    Timeline,
    UptimeCard,
} from '@/components/platform/system/sections';
import type {
    HealthHistory,
    HealthLinks,
    HealthSnapshot,
    Incident,
} from '@/components/platform/system/types';
import { relative } from '@/components/workspace/admin/format';
import { refresh } from '@/routes/admin/system';
import { banner as bannerRoute } from '@/routes/admin/system/incidents';

type Props = {
    health: HealthSnapshot;
    history: HealthHistory;
    incident: Incident | null;
    recent_incidents: Incident[];
    links: HealthLinks;
};

const SEVERITY: Record<Incident['severity'], string> = {
    minor: 'Minor',
    major: 'Major',
    critical: 'Critical',
};

const POLL_MS = 30_000;

function host(url: string | null): string | null {
    if (!url) {
        return null;
    }

    try {
        return new URL(url).host;
    } catch {
        return url;
    }
}

/** Admin console · System health (Figma Degraded 37:48872 / Incident 37:49542). English-only. */
export default function AdminSystemHealth({
    health,
    history,
    incident,
    recent_incidents,
    links,
}: Props) {
    const [incidentOpen, setIncidentOpen] = React.useState(false);
    const [postOpen, setPostOpen] = React.useState(false);
    const [resolveOpen, setResolveOpen] = React.useState(false);
    const [refreshing, setRefreshing] = React.useState(false);
    const [bannerSaving, setBannerSaving] = React.useState(false);

    // Live page: re-read the (30 s cached) snapshot while the tab is open.
    React.useEffect(() => {
        const id = window.setInterval(() => {
            if (document.visibilityState === 'visible') {
                router.reload({ only: ['health', 'history', 'incident'] });
            }
        }, POLL_MS);

        return () => window.clearInterval(id);
    }, []);

    const statusPage = host(links.status_page);
    const problems = health.services.filter(
        (s) => s.status === 'broken' || s.status === 'degraded',
    );
    const deps = health.dependencies.filter(
        (d) => d.status === 'broken' || d.status === 'degraded',
    );

    const scrollTo = (id: string) =>
        document
            .getElementById(id)
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    return (
        <>
            <Head title="System health · Admin" />
            <PageHeader
                title="System health"
                description={
                    <>
                        Live status of platform services and third-party
                        dependencies.
                        {statusPage ? ` Public status page: ${statusPage}` : ''}
                    </>
                }
                actions={
                    <>
                        {links.runbooks ? (
                            <Button variant="secondary" asChild>
                                <a
                                    href={links.runbooks}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    <BookOpen />
                                    Open runbooks
                                </a>
                            </Button>
                        ) : (
                            <Button
                                variant="secondary"
                                leadingIcon={<BookOpen />}
                                disabled
                                title="Set RUNBOOKS_URL to link the runbooks"
                            >
                                Open runbooks
                            </Button>
                        )}
                        <Button
                            leadingIcon={
                                incident ? <Pencil /> : <AlertTriangle />
                            }
                            onClick={() => setIncidentOpen(true)}
                        >
                            {incident ? 'Update incident' : 'Declare incident'}
                        </Button>
                    </>
                }
            />

            {incident ? (
                <Alert
                    type={incident.severity === 'minor' ? 'warning' : 'error'}
                    title={`${incident.code} · ${SEVERITY[incident.severity]} — ${incident.title}`}
                    description={[
                        `Started ${hm(incident.started_at)}`,
                        minutes(incident.duration_minutes),
                        incident.declared_by
                            ? `Declared by ${incident.declared_by}`
                            : null,
                        incident.show_banner
                            ? 'Tenant banner is LIVE in Bangla + English'
                            : 'Tenant banner is hidden',
                    ]
                        .filter(Boolean)
                        .join(' · ')}
                    action={
                        <AlertAction
                            className={
                                incident.severity === 'minor'
                                    ? 'text-warning-text'
                                    : 'text-danger-text'
                            }
                            onClick={() => scrollTo('incident-timeline')}
                        >
                            View timeline
                        </AlertAction>
                    }
                />
            ) : problems.length > 0 || deps.length > 0 ? (
                <Alert
                    type={health.overall === 'broken' ? 'error' : 'warning'}
                    title={`${health.overall === 'broken' ? 'Service disruption' : 'Degraded performance'} — ${[
                        ...problems.map((p) => p.name),
                        ...deps.map((d) => d.name),
                    ].join(', ')}`}
                    description={[
                        ...problems.map(
                            (p) => `${p.name}: ${p.metric} (${p.detail})`,
                        ),
                        health.fallback?.active
                            ? `Automatic failover to ${health.fallback.provider ?? 'the secondary model'} is active for ${health.fallback.serving_pct}% of AI traffic.`
                            : null,
                    ]
                        .filter(Boolean)
                        .join(' · ')}
                    action={
                        <AlertAction
                            className={
                                health.overall === 'broken'
                                    ? 'text-danger-text'
                                    : 'text-warning-text'
                            }
                            onClick={() => scrollTo('platform-services')}
                        >
                            View details
                        </AlertAction>
                    }
                />
            ) : (
                <Alert
                    type="success"
                    title="All systems operational"
                    description={`Every check passed ${relative(health.checked_at)}. Checks refresh every 30 seconds.`}
                />
            )}

            <SectionCard
                id="platform-services"
                title="Platform services"
                action={
                    <>
                        <span className="hidden text-caption text-secondary sm:inline">
                            Checked {relative(health.checked_at)}
                        </span>
                        <Button
                            variant="ghost"
                            size="sm"
                            leadingIcon={<RefreshCw />}
                            loading={refreshing}
                            onClick={() =>
                                router.post(
                                    refresh().url,
                                    {},
                                    {
                                        preserveScroll: true,
                                        onStart: () => setRefreshing(true),
                                        onFinish: () => setRefreshing(false),
                                    },
                                )
                            }
                        >
                            Re-run checks
                        </Button>
                    </>
                }
            >
                <ServiceGrid services={health.services} />
            </SectionCard>

            <div className="flex flex-col items-start gap-4 lg:flex-row">
                <div className="flex w-full min-w-0 flex-1 flex-col gap-4">
                    {incident ? (
                        <SectionCard
                            id="incident-timeline"
                            title="Incident timeline"
                            className="scroll-mt-6 gap-2.5"
                        >
                            <Timeline updates={incident.updates ?? []} />
                            <div className="flex flex-wrap items-center gap-2">
                                <Switch
                                    checked={incident.show_banner}
                                    disabled={bannerSaving}
                                    onCheckedChange={(v) =>
                                        router.put(
                                            bannerRoute(incident.id).url,
                                            { show_banner: v },
                                            {
                                                preserveScroll: true,
                                                onStart: () =>
                                                    setBannerSaving(true),
                                                onFinish: () =>
                                                    setBannerSaving(false),
                                            },
                                        )
                                    }
                                    label="Show incident banner to tenants"
                                />
                                <span className="flex-1" />
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    leadingIcon={<Send />}
                                    onClick={() => setPostOpen(true)}
                                >
                                    Post update
                                </Button>
                                <Button
                                    size="sm"
                                    leadingIcon={<Check />}
                                    onClick={() => setResolveOpen(true)}
                                >
                                    Resolve
                                </Button>
                            </div>
                        </SectionCard>
                    ) : (
                        <UptimeCard
                            history={history}
                            fallback={health.fallback}
                        />
                    )}
                    <QueuesCard queues={health.queues} />
                    <ProvidersCard providers={health.providers} />
                    {incident ? (
                        <UptimeCard
                            history={history}
                            fallback={health.fallback}
                        />
                    ) : null}
                </div>
                <div className="flex w-full shrink-0 flex-col gap-4 lg:w-[360px]">
                    <DependenciesCard dependencies={health.dependencies} />
                    <LinksCard links={links} />
                    {recent_incidents.length > 0 ? (
                        <SectionCard title="Recent incidents" className="gap-1">
                            <ul className="flex flex-col">
                                {recent_incidents.map((i) => (
                                    <li
                                        key={i.id}
                                        className="flex flex-col gap-0.5 border-b border-subtle py-2 last:border-b-0"
                                    >
                                        <span className="text-label text-primary">
                                            <span className="font-mono-id">
                                                {i.code}
                                            </span>
                                            {` · ${i.title}`}
                                        </span>
                                        <span className="text-caption text-secondary">
                                            {SEVERITY[i.severity]} ·{' '}
                                            {relative(i.started_at)} ·{' '}
                                            {minutes(i.duration_minutes)}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </SectionCard>
                    ) : null}
                </div>
            </div>

            <IncidentDialog
                open={incidentOpen}
                onOpenChange={setIncidentOpen}
                incident={incident}
            />
            {incident ? (
                <>
                    <PostUpdateDialog
                        open={postOpen}
                        onOpenChange={setPostOpen}
                        incident={incident}
                    />
                    <ResolveDialog
                        open={resolveOpen}
                        onOpenChange={setResolveOpen}
                        incident={incident}
                    />
                </>
            ) : null}
        </>
    );
}
