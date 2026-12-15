import { Deferred, Head, router } from '@inertiajs/react';
import {
    CircleCheck,
    CircleX,
    Globe,
    MoreHorizontal,
    Play,
    Plus,
    TriangleAlert,
} from 'lucide-react';
import * as React from 'react';
import {
    AddChannelCards,
    planChip,
} from '@/components/channels/add-channel-cards';
import {
    channelKind,
    channelTitle,
    HealthChips,
    Sparkline,
    StateBadge,
    useChannelSubtitle,
} from '@/components/channels/channel-meta';
import { DisconnectDialog } from '@/components/channels/disconnect-dialog';
import { HealthSheet } from '@/components/channels/health-sheet';
import { ReconnectDialog } from '@/components/channels/reconnect-dialog';
import type {
    Channel,
    Kpis,
    MetaConfig,
    Usage,
} from '@/components/channels/types';
import { WhatsappSignupDialog } from '@/components/channels/whatsapp-signup-dialog';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChannelLogo } from '@/components/ui/channel-icon';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiCard } from '@/components/ui/kpi-card';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import {
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { t as translate, useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { useEcho } from '@/lib/echo';
import { cn } from '@/lib/utils';
import channelRoutes from '@/routes/channels';
import type { SharedProps } from '@/types';
import { usePage } from '@inertiajs/react';

type Props = {
    channels: Channel[];
    kpis: Kpis;
    usage?: Usage;
    meta: MetaConfig;
    confirmations: Record<string, string>;
};

/** Channels overview — Figma 11 Channels / List (37:47850). */
export default function ChannelsIndex({
    channels,
    kpis,
    usage,
    meta,
    confirmations,
}: Props) {
    const t = useT();
    const subtitle = useChannelSubtitle();
    const { props } = usePage<SharedProps>();
    const workspaceId = (
        props as unknown as { workspace?: { id: string } | null }
    ).workspace?.id;
    const [selectedId, setSelectedId] = React.useState<string | null>(null);
    const [disconnecting, setDisconnecting] = React.useState<Channel | null>(
        null,
    );
    const [reconnecting, setReconnecting] = React.useState<Channel | null>(
        null,
    );
    // `?connect=whatsapp` (WhatsApp slot notifications) opens the WhatsApp connect dialog.
    const [waOpen, setWaOpen] = React.useState(
        () =>
            typeof window !== 'undefined' &&
            new URLSearchParams(window.location.search).get('connect') ===
                'whatsapp',
    );
    const [waReconnect, setWaReconnect] = React.useState(false);
    const addRef = React.useRef<HTMLElement>(null);
    const selected = channels.find((c) => c.id === selectedId) ?? null;
    const broken = channels.filter((c) => c.health.state === 'broken');

    // Live status: reload the list when a channel changes (connect, needs_reauth, health check).
    useEcho(
        workspaceId ? `workspace.${workspaceId}` : '',
        '.channel.updated',
        () => router.reload({ only: ['channels', 'kpis', 'confirmations'] }),
        [workspaceId],
        'private',
    );

    const kpiWarnHint = channels.find((c) => c.health.state === 'warning');

    return (
        <>
            <Head title={t('channels.title')} />
            <div className="flex w-full flex-col gap-6 px-4 py-6 sm:px-8">
                <PageHeader
                    title={t('channels.title')}
                    description={t('channels.subtitle')}
                    actions={
                        <>
                            <Button
                                variant="ghost"
                                onClick={() => {
                                    window.location.href = '/tutorials';
                                }}
                            >
                                <Play aria-hidden />
                                {t('channels.setup_guide')}
                            </Button>
                            <Button
                                onClick={() =>
                                    addRef.current?.scrollIntoView({
                                        behavior: 'smooth',
                                    })
                                }
                            >
                                <Plus aria-hidden />
                                {t('channels.add_channel')}
                            </Button>
                        </>
                    }
                />

                {broken[0] ? (
                    <Alert
                        type="error"
                        title={t('channels.banner.title', {
                            name: channelTitle(broken[0]),
                            type:
                                broken[0].type === 'whatsapp'
                                    ? 'WhatsApp'
                                    : broken[0].type === 'instagram'
                                      ? 'Instagram'
                                      : 'Facebook',
                        })}
                        description={t(
                            broken[0].health.issue === 'app_removed'
                                ? 'channels.banner.app_removed'
                                : broken[0].health.issue === 'token_invalid'
                                  ? 'channels.banner.token_invalid'
                                  : 'channels.banner.generic',
                        )}
                        action={
                            <Button
                                variant="danger-ghost"
                                size="sm"
                                onClick={() => setReconnecting(broken[0])}
                            >
                                {t('channels.banner.action')}
                            </Button>
                        }
                    />
                ) : null}

                {channels.length === 0 ? (
                    <EmptyState
                        icon={<Globe />}
                        tone="brand"
                        title={t('channels.empty.title')}
                        description={t('channels.empty.body')}
                    />
                ) : (
                    <>
                        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                            <KpiCard
                                label={t('channels.kpi.connected')}
                                value={formatNumber(kpis.connected)}
                                icon={<Globe />}
                                iconTone="brand"
                                comparison={
                                    usage?.fb_pages.limit != null
                                        ? t('channels.kpi.plan_limit', {
                                              count: usage.fb_pages.limit,
                                          })
                                        : t('channels.kpi.unlimited')
                                }
                            />
                            <KpiCard
                                label={t('channels.kpi.healthy')}
                                value={formatNumber(kpis.healthy)}
                                icon={<CircleCheck />}
                                iconTone="brand"
                                comparison={t('channels.kpi.all_pass')}
                            />
                            <KpiCard
                                label={t('channels.kpi.warning')}
                                value={formatNumber(kpis.warning)}
                                icon={<TriangleAlert />}
                                iconTone="brand"
                                comparison={
                                    kpiWarnHint
                                        ? channelTitle(kpiWarnHint)
                                        : t('channels.kpi.no_warnings')
                                }
                            />
                            <KpiCard
                                label={t('channels.kpi.broken')}
                                value={formatNumber(kpis.broken)}
                                icon={<CircleX />}
                                iconTone="brand"
                                comparison={
                                    kpis.broken > 0
                                        ? t('channels.kpi.token_expired')
                                        : t('channels.kpi.no_problems')
                                }
                            />
                        </div>

                        <TableContainer>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>
                                            {t('channels.table.channel')}
                                        </TableHead>
                                        <TableHead>
                                            {t('channels.table.status')}
                                        </TableHead>
                                        <TableHead className="hidden md:table-cell">
                                            {t('channels.table.health')}
                                        </TableHead>
                                        <TableHead className="hidden sm:table-cell">
                                            {t('channels.table.today')}
                                        </TableHead>
                                        <TableHead align="end">
                                            <span className="sr-only">
                                                {t('channels.table.actions')}
                                            </span>
                                        </TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {channels.map((c) => {
                                        const isBroken =
                                            c.health.state === 'broken';
                                        return (
                                            <TableRow
                                                key={c.id}
                                                className={cn(
                                                    isBroken &&
                                                        'bg-danger-subtle/50 hover:bg-danger-subtle/60',
                                                )}
                                            >
                                                <TableCell>
                                                    <button
                                                        type="button"
                                                        className="flex items-center gap-3 text-start"
                                                        onClick={() =>
                                                            setSelectedId(c.id)
                                                        }
                                                    >
                                                        <ChannelLogo
                                                            channel={channelKind(
                                                                c,
                                                            )}
                                                            size={36}
                                                        />
                                                        <span className="min-w-0">
                                                            <span
                                                                className={cn(
                                                                    'block truncate text-label-lg text-primary',
                                                                    c.type ===
                                                                        'whatsapp' &&
                                                                        'font-mono-id',
                                                                )}
                                                            >
                                                                {channelTitle(
                                                                    c,
                                                                )}
                                                            </span>
                                                            <span className="block truncate text-body-sm text-secondary">
                                                                {subtitle(c)}
                                                            </span>
                                                        </span>
                                                    </button>
                                                </TableCell>
                                                <TableCell>
                                                    <StateBadge
                                                        state={c.health.state}
                                                    />
                                                </TableCell>
                                                <TableCell className="hidden max-w-[340px] md:table-cell">
                                                    <HealthChips channel={c} />
                                                </TableCell>
                                                <TableCell className="hidden sm:table-cell">
                                                    <span className="flex items-center gap-3">
                                                        <span className="w-8 text-label-lg text-primary tabular">
                                                            {formatNumber(
                                                                c.stats
                                                                    ?.today ??
                                                                    0,
                                                            )}
                                                        </span>
                                                        <Sparkline
                                                            values={
                                                                c.stats
                                                                    ?.spark ??
                                                                Array(8).fill(0)
                                                            }
                                                            tone={
                                                                isBroken
                                                                    ? 'danger'
                                                                    : 'brand'
                                                            }
                                                        />
                                                    </span>
                                                </TableCell>
                                                <TableCell align="end">
                                                    <span className="flex items-center justify-end gap-1">
                                                        {isBroken ? (
                                                            <Button
                                                                variant="danger"
                                                                size="sm"
                                                                onClick={() =>
                                                                    setReconnecting(
                                                                        c,
                                                                    )
                                                                }
                                                            >
                                                                {t(
                                                                    'channels.table.reconnect',
                                                                )}
                                                            </Button>
                                                        ) : (
                                                            <Button
                                                                variant="secondary"
                                                                size="sm"
                                                                onClick={() =>
                                                                    setSelectedId(
                                                                        c.id,
                                                                    )
                                                                }
                                                            >
                                                                {t(
                                                                    'channels.table.manage',
                                                                )}
                                                            </Button>
                                                        )}
                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger
                                                                asChild
                                                            >
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    aria-label={t(
                                                                        'channels.table.actions',
                                                                    )}
                                                                    className="size-8"
                                                                >
                                                                    <MoreHorizontal
                                                                        aria-hidden
                                                                    />
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end">
                                                                <DropdownMenuItem
                                                                    onSelect={() =>
                                                                        setSelectedId(
                                                                            c.id,
                                                                        )
                                                                    }
                                                                >
                                                                    {t(
                                                                        'channels.menu.health',
                                                                    )}
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    onSelect={() =>
                                                                        router.post(
                                                                            channelRoutes.health(
                                                                                c.id,
                                                                            )
                                                                                .url,
                                                                            {},
                                                                            {
                                                                                preserveScroll: true,
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    {t(
                                                                        'channels.menu.check_now',
                                                                    )}
                                                                </DropdownMenuItem>
                                                                {c.type ===
                                                                'whatsapp' ? (
                                                                    <DropdownMenuItem
                                                                        onSelect={() =>
                                                                            router.visit(
                                                                                channelRoutes.templates.index()
                                                                                    .url,
                                                                            )
                                                                        }
                                                                    >
                                                                        {t(
                                                                            'channels.menu.templates',
                                                                        )}
                                                                    </DropdownMenuItem>
                                                                ) : null}
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    variant="destructive"
                                                                    onSelect={() =>
                                                                        setDisconnecting(
                                                                            c,
                                                                        )
                                                                    }
                                                                >
                                                                    {t(
                                                                        'channels.menu.disconnect',
                                                                    )}
                                                                </DropdownMenuItem>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    </span>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </>
                )}

                <section ref={addRef} className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-end justify-between gap-2">
                        <div>
                            <h2 className="text-h3 text-primary">
                                {t('channels.add.title')}
                            </h2>
                            <p className="text-body-sm text-secondary">
                                {t('channels.add.subtitle')}
                            </p>
                        </div>
                        <Deferred
                            data="usage"
                            fallback={<Skeleton className="h-6 w-40" />}
                        >
                            {planChip(usage, t) ? (
                                <Badge tone="brand" size="sm">
                                    {planChip(usage, t)}
                                </Badge>
                            ) : (
                                <span />
                            )}
                        </Deferred>
                    </div>
                    <AddChannelCards
                        usage={usage}
                        meta={meta}
                        onWhatsapp={() => setWaOpen(true)}
                    />
                </section>
            </div>

            <HealthSheet
                channel={selected}
                onOpenChange={(o) => !o && setSelectedId(null)}
                onReconnect={(c) => {
                    setSelectedId(null);
                    setReconnecting(c);
                }}
                onDisconnect={(c) => {
                    setSelectedId(null);
                    setDisconnecting(c);
                }}
            />
            <DisconnectDialog
                channel={disconnecting}
                digits={
                    disconnecting ? (confirmations[disconnecting.id] ?? '') : ''
                }
                onOpenChange={(o) => !o && setDisconnecting(null)}
            />
            <ReconnectDialog
                channel={reconnecting}
                onOpenChange={(o) => !o && setReconnecting(null)}
                onWhatsapp={() => {
                    setWaReconnect(true);
                    setWaOpen(true);
                }}
            />
            <WhatsappSignupDialog
                open={waOpen}
                onOpenChange={(o) => {
                    setWaOpen(o);
                    if (!o) {
                        setWaReconnect(false);
                    }
                }}
                meta={meta}
                reconnect={waReconnect}
            />
        </>
    );
}

ChannelsIndex.layout = () => ({
    breadcrumbs: [
        { label: translate('core.nav.settings'), href: '/settings' },
        { label: translate('channels.title'), href: channelRoutes.index().url },
    ],
});
