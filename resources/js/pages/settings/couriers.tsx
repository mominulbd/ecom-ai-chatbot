import { Deferred, Head, router, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    Info,
    MoreHorizontal,
    Plus,
    RefreshCw,
    SlidersHorizontal,
    Star,
    Trash2,
    Truck,
    Zap,
} from 'lucide-react';
import * as React from 'react';
import { CourierApiError, courierFetch } from '@/components/couriers/api';
import { ConnectCourierDrawer } from '@/components/couriers/connect-drawer';
import { CourierLogo } from '@/components/couriers/courier-logo';
import { rateTone, TIER_BADGE } from '@/components/couriers/risk-utils';
import { RoutingRules } from '@/components/couriers/routing-rules';
import type {
    CourierAccount,
    CourierCode,
    CourierRate,
    CouriersOverview,
    CourierSettings,
    RiskTier,
    Zone,
} from '@/components/couriers/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Field } from '@/components/ui/field';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/kpi-card';
import { PageHeader } from '@/components/ui/page-header';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toaster';
import { t as translate, useT } from '@/i18n';
import {
    formatBDT,
    formatNumber,
    formatRelative,
    formatTime,
    localizeDigits,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import {
    destroy as destroyAccount,
    test as testAccount,
    update as updateAccount,
} from '@/routes/couriers/accounts';
import { update as updateSettings } from '@/routes/couriers/settings';
import { index as settingsHome } from '@/routes/workspace/settings';

type PageProps = { couriers?: CouriersOverview; canManage: boolean };
type DrawerState = {
    courier: CourierCode;
    name: string;
    account: CourierAccount | null;
    mode: 'connect' | 'edit';
} | null;

const ZONES: Zone[] = ['inside_dhaka', 'sub_area', 'outside_dhaka'];

/** Settings → Couriers & delivery (Figma 87:8631). */
export default function CouriersSettings() {
    const t = useT();
    const { couriers, canManage } = usePage<PageProps>().props;
    const [drawer, setDrawer] = React.useState<DrawerState>(null);
    const reload = React.useCallback(
        () => router.reload({ only: ['couriers'] }),
        [],
    );

    return (
        <>
            <Head title={t('couriers.page.title')} />
            <PageHeader
                title={t('couriers.page.title')}
                description={t('couriers.page.description')}
                actions={
                    canManage && couriers ? (
                        <AddCourierMenu
                            overview={couriers}
                            onPick={(c, name) =>
                                setDrawer({
                                    courier: c,
                                    name,
                                    account: null,
                                    mode: 'connect',
                                })
                            }
                        />
                    ) : null
                }
            />
            <Deferred
                data="couriers"
                fallback={<PageSkeleton />}
                rescue={<PageError />}
            >
                {couriers ? (
                    <Content
                        overview={couriers}
                        canManage={canManage}
                        onOpen={setDrawer}
                        onSaved={reload}
                    />
                ) : (
                    <PageSkeleton />
                )}
            </Deferred>
            {couriers ? (
                <ConnectCourierDrawer
                    open={drawer !== null}
                    onOpenChange={(o) => !o && setDrawer(null)}
                    courier={drawer?.courier ?? null}
                    name={drawer?.name ?? ''}
                    account={drawer?.account}
                    mode={drawer?.mode}
                    overview={couriers}
                    onSaved={reload}
                />
            ) : null}
        </>
    );
}

CouriersSettings.layout = () => ({
    breadcrumbs: [
        {
            label: translate('workspace.settings.breadcrumb'),
            href: settingsHome.url(),
        },
        { label: translate('couriers.page.title') },
    ],
    settingsWide: true,
    settingsHideHeader: true,
});

function AddCourierMenu({
    overview,
    onPick,
}: {
    overview: CouriersOverview;
    onPick: (c: CourierCode, name: string) => void;
}) {
    const t = useT();

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button leadingIcon={<Plus />}>{t('couriers.page.add')}</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
                {overview.available
                    .filter((a) => a.api || a.courier === 'own_rider')
                    .map((a) => (
                        <DropdownMenuItem
                            key={a.courier}
                            onSelect={() => onPick(a.courier, a.name)}
                        >
                            <CourierLogo
                                courier={a.courier}
                                name={a.name}
                                size="xs"
                            />
                            {a.name}
                        </DropdownMenuItem>
                    ))}
                {!overview.fraud.account ? (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            onSelect={() => onPick('bdcourier', 'BDCourier')}
                        >
                            <CourierLogo
                                courier="bdcourier"
                                name="BDCourier"
                                size="xs"
                            />
                            BDCourier
                        </DropdownMenuItem>
                    </>
                ) : null}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function Content({
    overview,
    canManage,
    onOpen,
    onSaved,
}: {
    overview: CouriersOverview;
    canManage: boolean;
    onOpen: (s: DrawerState) => void;
    onSaved: () => void;
}) {
    const t = useT();
    const lastSync =
        overview.synced_at ??
        overview.accounts
            .map((a) => a.last_test?.tested_at)
            .filter((v): v is string => typeof v === 'string')
            .sort((a, b) => a.localeCompare(b))
            .pop() ??
        null;

    return (
        <div className="flex flex-col gap-6">
            <Kpis overview={overview} />

            <section
                className="flex flex-col gap-3"
                aria-labelledby="connected-couriers"
            >
                <div className="flex flex-wrap items-center gap-2">
                    <h2
                        id="connected-couriers"
                        className="text-title text-primary"
                    >
                        {t('couriers.connected.title')}
                    </h2>
                    <Badge tone="neutral" size="sm">
                        {t('couriers.connected.count', {
                            count: overview.accounts.length,
                        })}
                    </Badge>
                    <span className="flex-1" />
                    {lastSync ? (
                        <span className="text-caption text-tertiary">
                            {t('couriers.connected.synced', {
                                time: formatTime(lastSync),
                            })}
                        </span>
                    ) : null}
                </div>
                {overview.accounts.length === 0 ? (
                    <EmptyState
                        icon={<Truck />}
                        title={t('couriers.connected.empty_title')}
                        description={t('couriers.connected.empty_body')}
                        className="rounded-lg border border-default bg-surface"
                        actions={
                            canManage ? (
                                <Button
                                    leadingIcon={<Plus />}
                                    onClick={() =>
                                        onOpen({
                                            courier: 'steadfast',
                                            name: 'Steadfast',
                                            account: null,
                                            mode: 'connect',
                                        })
                                    }
                                >
                                    {t('couriers.drawer.connect_title', {
                                        courier: 'Steadfast',
                                    })}
                                </Button>
                            ) : null
                        }
                    />
                ) : (
                    overview.accounts.map((a) => (
                        <CourierCard
                            key={a.id}
                            account={a}
                            overview={overview}
                            canManage={canManage}
                            onOpen={onOpen}
                            onSaved={onSaved}
                        />
                    ))
                )}
            </section>

            {overview.available.length ? (
                <section
                    className="flex flex-col gap-3"
                    aria-labelledby="more-couriers"
                >
                    <h2 id="more-couriers" className="text-title text-primary">
                        {t('couriers.available.title')}
                    </h2>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {overview.available.map((a) => (
                            <div
                                key={a.courier}
                                className="flex flex-col gap-3 rounded-lg border border-default bg-surface p-4 shadow-xs"
                            >
                                <CourierLogo
                                    courier={a.courier}
                                    name={a.name}
                                    size={
                                        a.courier === 'delivery_tiger' ||
                                        a.courier === 'own_rider'
                                            ? 'lg'
                                            : 'xl'
                                    }
                                />
                                <div className="flex min-h-12 flex-col gap-0.5">
                                    <p className="text-label-lg text-primary">
                                        {a.name}
                                    </p>
                                    <p className="text-caption text-secondary">
                                        {t(
                                            `couriers.available.desc.${a.courier}`,
                                        )}
                                    </p>
                                </div>
                                {a.api || a.courier === 'own_rider' ? (
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        block
                                        leadingIcon={<Plus />}
                                        disabled={!canManage}
                                        onClick={() =>
                                            onOpen({
                                                courier: a.courier,
                                                name: a.name,
                                                account: null,
                                                mode: 'connect',
                                            })
                                        }
                                    >
                                        {a.courier === 'own_rider'
                                            ? t('couriers.available.setup')
                                            : t('couriers.available.connect')}
                                    </Button>
                                ) : (
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        block
                                        disabled
                                    >
                                        {t('couriers.available.coming_soon')}
                                    </Button>
                                )}
                            </div>
                        ))}
                    </div>
                </section>
            ) : null}

            <FraudCard
                overview={overview}
                canManage={canManage}
                onOpen={onOpen}
                onSaved={onSaved}
            />

            <RoutingRules
                rules={overview.rules}
                accounts={overview.accounts.filter(
                    (a) => a.status !== 'disconnected',
                )}
                enabled={overview.settings.auto_select}
                canManage={canManage}
                onSaved={onSaved}
            />

            <RatesTable overview={overview} />

            <BookingDefaults
                settings={overview.settings}
                canManage={canManage}
                onSaved={onSaved}
            />
        </div>
    );
}

function signed(n: number, fmt: (v: number) => string): string {
    return `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n))}`;
}

function Kpis({ overview }: { overview: CouriersOverview }) {
    const t = useT();
    const k = overview.kpis;
    const pct = (v: number) =>
        `${formatNumber(v, undefined, { maximumFractionDigits: 1 })}%`;
    const days = (v: number) => t('couriers.kpi.days', { count: v });

    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
                label={t('couriers.kpi.success')}
                value={k.success_rate !== null ? pct(k.success_rate) : '—'}
                delta={
                    k.success_rate_delta !== null
                        ? signed(k.success_rate_delta, pct)
                        : undefined
                }
                trend={
                    k.success_rate_delta
                        ? k.success_rate_delta > 0
                            ? 'up'
                            : 'down'
                        : 'neutral'
                }
                comparison={
                    k.finished_parcels
                        ? t('couriers.kpi.success_of', {
                              count: k.finished_parcels,
                          })
                        : t('couriers.kpi.no_data')
                }
            />
            <KpiCard
                label={t('couriers.kpi.avg_days')}
                value={k.avg_days !== null ? days(k.avg_days) : '—'}
                delta={
                    k.avg_days_delta !== null
                        ? signed(k.avg_days_delta, days)
                        : undefined
                }
                trend={
                    k.avg_days_delta
                        ? k.avg_days_delta > 0
                            ? 'up'
                            : 'down'
                        : 'neutral'
                }
                lowerIsBetter
                comparison={
                    k.avg_days_inside_dhaka !== null ||
                    k.avg_days_outside_dhaka !== null
                        ? t('couriers.kpi.avg_split', {
                              inside:
                                  k.avg_days_inside_dhaka !== null
                                      ? formatNumber(k.avg_days_inside_dhaka)
                                      : '—',
                              outside:
                                  k.avg_days_outside_dhaka !== null
                                      ? formatNumber(k.avg_days_outside_dhaka)
                                      : '—',
                          })
                        : undefined
                }
            />
            <KpiCard
                label={t('couriers.kpi.cod_pending')}
                value={formatBDT(k.cod_pending_minor)}
                delta={
                    k.cod_pending_delta_minor
                        ? signed(k.cod_pending_delta_minor, (v) => formatBDT(v))
                        : undefined
                }
                trend={k.cod_pending_delta_minor ? 'up' : 'neutral'}
                comparison={t('couriers.kpi.cod_couriers', {
                    count: k.cod_pending_couriers,
                })}
            />
            <KpiCard
                label={t('couriers.kpi.return_rate')}
                value={k.return_rate !== null ? pct(k.return_rate) : '—'}
                delta={
                    k.return_rate_delta !== null
                        ? signed(k.return_rate_delta, pct)
                        : undefined
                }
                trend={
                    k.return_rate_delta
                        ? k.return_rate_delta > 0
                            ? 'up'
                            : 'down'
                        : 'neutral'
                }
                lowerIsBetter
                comparison={t('couriers.kpi.returns', {
                    count: k.returned_parcels,
                })}
            />
        </div>
    );
}

function hintLine(a: CourierAccount, t: ReturnType<typeof useT>): string {
    const key = a.key_hint
        ? a.courier === 'carrybee' || a.courier === 'pathao'
            ? t('couriers.card.client_id', { key: a.key_hint })
            : a.courier === 'redx'
              ? t('couriers.card.token', { key: a.key_hint })
              : t('couriers.card.key', { key: a.key_hint })
        : null;

    return [
        key,
        a.store_name ? t('couriers.card.store', { name: a.store_name }) : null,
    ]
        .filter(Boolean)
        .join(' · ');
}

function TestLine({ account }: { account: CourierAccount }) {
    const t = useT();
    const lt = account.last_test;
    if (!lt) {
        return (
            <p className="text-caption text-tertiary">
                {t('couriers.card.never_tested')}
            </p>
        );
    }

    return (
        <p
            className={cn(
                'flex items-center gap-1.5 text-caption',
                lt.ok ? 'text-success-text' : 'text-danger-text',
            )}
        >
            <span
                className={cn(
                    'size-1.5 shrink-0 rounded-full',
                    lt.ok ? 'bg-success' : 'bg-danger',
                )}
                aria-hidden
            />
            {lt.ok
                ? t('couriers.card.test_ok', {
                      ms: localizeDigits(lt.latency_ms ?? 0),
                      time: formatRelative(lt.tested_at),
                  })
                : t('couriers.card.test_failed', {
                      error: lt.error ?? '',
                      time: formatRelative(lt.tested_at),
                  })}
        </p>
    );
}

function CourierCard({
    account: a,
    overview,
    canManage,
    onOpen,
    onSaved,
}: {
    account: CourierAccount;
    overview: CouriersOverview;
    canManage: boolean;
    onOpen: (s: DrawerState) => void;
    onSaved: () => void;
}) {
    const t = useT();
    const [testing, setTesting] = React.useState(false);
    const [confirm, setConfirm] = React.useState(false);
    const broken = a.status === 'needs_reauth' || a.status === 'error';
    const s = a.stats;
    const fallback =
        overview.accounts.find((x) => x.is_default && x.id !== a.id)?.name ??
        overview.accounts.find((x) => x.id !== a.id)?.name;

    const test = async () => {
        setTesting(true);
        try {
            const res = await courierFetch<{ data: CourierAccount }>(
                testAccount.url(a.id),
                { method: 'POST', body: {} },
            );
            if (res.data.last_test?.ok) {
                toast.success(
                    t('couriers.card.test_success_toast', { courier: a.name }),
                );
            } else {
                toast.error(
                    t('couriers.card.test_failed_toast', { courier: a.name }),
                    { description: res.data.last_test?.error ?? undefined },
                );
            }
            onSaved();
        } catch (e) {
            toast.error(e instanceof CourierApiError ? e.message : String(e));
        } finally {
            setTesting(false);
        }
    };
    const makeDefault = async () => {
        await courierFetch(updateAccount.url(a.id), {
            method: 'PATCH',
            body: { is_default: true },
        });
        onSaved();
    };
    const disconnect = async () => {
        await courierFetch(destroyAccount.url(a.id), { method: 'DELETE' });
        setConfirm(false);
        onSaved();
    };

    return (
        <article
            className={cn(
                'flex flex-col gap-3 rounded-lg border bg-surface p-4 shadow-xs',
                broken ? 'border-danger' : 'border-default',
            )}
        >
            <div className="flex flex-wrap items-start gap-3">
                <CourierLogo courier={a.courier} name={a.name} size="xl" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-title text-primary">{a.name}</h3>
                        <Badge
                            tone={broken ? 'danger' : 'success'}
                            size="sm"
                            dot
                        >
                            {t(`couriers.account_status.${a.status}`)}
                        </Badge>
                        {a.is_default ? (
                            <Badge tone="brand" size="sm">
                                {t('couriers.badge.default')}
                            </Badge>
                        ) : null}
                        {a.is_backup ? (
                            <Badge tone="neutral" size="sm">
                                {t('couriers.badge.backup')}
                            </Badge>
                        ) : null}
                    </div>
                    {broken ? (
                        <p className="text-caption text-danger-text">
                            {s?.active_parcels && fallback
                                ? t('couriers.card.expired_note', {
                                      count: s.active_parcels,
                                      fallback,
                                  })
                                : t('couriers.card.expired_note_plain')}
                        </p>
                    ) : (
                        <p className="truncate text-caption text-secondary">
                            {hintLine(a, t)}
                        </p>
                    )}
                    <TestLine account={a} />
                </div>
                <div className="flex items-center gap-1">
                    {broken ? (
                        <Button
                            size="sm"
                            leadingIcon={<RefreshCw />}
                            disabled={!canManage}
                            onClick={() =>
                                onOpen({
                                    courier: a.courier,
                                    name: a.name,
                                    account: a,
                                    mode: 'connect',
                                })
                            }
                        >
                            {t('couriers.card.reconnect')}
                        </Button>
                    ) : (
                        <>
                            <Button
                                size="sm"
                                variant="ghost"
                                leadingIcon={<Zap />}
                                loading={testing}
                                disabled={!canManage}
                                onClick={test}
                            >
                                {testing
                                    ? t('couriers.card.testing')
                                    : t('couriers.card.test')}
                            </Button>
                            <Button
                                size="sm"
                                variant="secondary"
                                leadingIcon={<SlidersHorizontal />}
                                disabled={!canManage}
                                onClick={() =>
                                    onOpen({
                                        courier: a.courier,
                                        name: a.name,
                                        account: a,
                                        mode: 'edit',
                                    })
                                }
                            >
                                {t('couriers.card.settings')}
                            </Button>
                        </>
                    )}
                    {canManage ? (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <IconButton
                                    size="sm"
                                    label={t('couriers.card.more')}
                                    icon={<MoreHorizontal />}
                                />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {broken ? (
                                    <DropdownMenuItem onSelect={test}>
                                        <Zap /> {t('couriers.card.test')}
                                    </DropdownMenuItem>
                                ) : null}
                                {!a.is_default && !broken ? (
                                    <DropdownMenuItem onSelect={makeDefault}>
                                        <Star />{' '}
                                        {t('couriers.card.set_default')}
                                    </DropdownMenuItem>
                                ) : null}
                                <DropdownMenuItem
                                    onSelect={() =>
                                        onOpen({
                                            courier: a.courier,
                                            name: a.name,
                                            account: a,
                                            mode: 'edit',
                                        })
                                    }
                                >
                                    <SlidersHorizontal />{' '}
                                    {t('couriers.card.settings')}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    variant="destructive"
                                    onSelect={() => setConfirm(true)}
                                >
                                    <Trash2 /> {t('couriers.card.disconnect')}
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    ) : null}
                </div>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-md bg-subtle p-3 sm:flex sm:flex-row sm:items-center">
                <Stat
                    label={t('couriers.card.where_used')}
                    value={
                        a.usage_label ??
                        (a.is_default ? t('couriers.badge.default') : '—')
                    }
                    className="col-span-2 flex-1"
                />
                <Stat
                    label={t('couriers.card.success')}
                    value={
                        s?.success_rate !== null &&
                        s?.success_rate !== undefined
                            ? `${formatNumber(s.success_rate)}%`
                            : '—'
                    }
                />
                <Stat
                    label={t('couriers.card.avg_time')}
                    value={
                        s?.avg_days !== null && s?.avg_days !== undefined
                            ? t('couriers.kpi.days', { count: s.avg_days })
                            : '—'
                    }
                />
                {broken ? (
                    <Stat
                        label={t('couriers.card.stuck')}
                        value={t('couriers.card.parcels', {
                            count: s?.active_parcels ?? 0,
                        })}
                        danger
                    />
                ) : (
                    <Stat
                        label={t('couriers.card.this_month')}
                        value={t('couriers.card.parcels', {
                            count: s?.month_parcels ?? 0,
                        })}
                    />
                )}
                <Stat
                    label={t('couriers.card.cod_pending')}
                    value={formatBDT(s?.cod_pending_minor ?? 0)}
                />
            </div>

            <Dialog open={confirm} onOpenChange={setConfirm}>
                <DialogContent size="sm">
                    <DialogHeader>
                        <DialogTitle>
                            {t('couriers.card.disconnect_confirm', {
                                courier: a.name,
                            })}
                        </DialogTitle>
                        <DialogDescription>
                            {t('couriers.card.disconnect_body')}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="ghost"
                            onClick={() => setConfirm(false)}
                        >
                            {t('couriers.drawer.cancel')}
                        </Button>
                        <Button variant="danger" onClick={disconnect}>
                            {t('couriers.card.disconnect')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </article>
    );
}

function Stat({
    label,
    value,
    danger,
    className,
}: {
    label: string;
    value: React.ReactNode;
    danger?: boolean;
    className?: string;
}) {
    return (
        <div className={cn('flex min-w-0 flex-col sm:w-[108px]', className)}>
            <span className="text-caption text-tertiary">{label}</span>
            <span
                className={cn(
                    'truncate text-body-sm font-medium tabular',
                    danger ? 'text-danger-text' : 'text-primary',
                )}
            >
                {value}
            </span>
        </div>
    );
}

const TIERS: { tier: Exclude<RiskTier, 'new'> }[] = [
    { tier: 'safe' },
    { tier: 'caution' },
    { tier: 'risky' },
    { tier: 'hold' },
];

function FraudCard({
    overview,
    canManage,
    onOpen,
    onSaved,
}: {
    overview: CouriersOverview;
    canManage: boolean;
    onOpen: (s: DrawerState) => void;
    onSaved: () => void;
}) {
    const t = useT();
    const { account, stats, sample } = overview.fraud;
    const [settings, setSettings] = React.useState(overview.settings);
    React.useEffect(() => setSettings(overview.settings), [overview.settings]);

    const patch = async (p: Partial<CourierSettings>) => {
        const prev = settings;
        setSettings({ ...settings, ...p });
        try {
            await courierFetch(updateSettings.url(), {
                method: 'PATCH',
                body: p,
            });
            onSaved();
        } catch (e) {
            setSettings(prev);
            toast.error(e instanceof CourierApiError ? e.message : String(e));
        }
    };

    const usage = stats.check_limit
        ? Math.min(100, (stats.checks_this_month / stats.check_limit) * 100)
        : 0;
    const lt = account?.last_test;

    return (
        <section
            className="flex flex-col gap-4 rounded-lg border border-default bg-surface p-5 shadow-xs"
            aria-labelledby="fraud-check"
        >
            <div className="flex flex-wrap items-start gap-3">
                <CourierLogo courier="bdcourier" name="BDCourier" size="xl" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2
                            id="fraud-check"
                            className="text-title text-primary"
                        >
                            {t('couriers.fraud.title')}
                        </h2>
                        {account ? (
                            <Badge
                                tone={
                                    account.status === 'connected'
                                        ? 'success'
                                        : 'danger'
                                }
                                size="sm"
                                dot
                            >
                                {t(`couriers.account_status.${account.status}`)}
                            </Badge>
                        ) : null}
                    </div>
                    <p className="text-body-sm text-secondary">
                        {t('couriers.fraud.description')}
                    </p>
                    {account ? (
                        <p
                            className={cn(
                                'text-caption',
                                lt && !lt.ok
                                    ? 'text-danger-text'
                                    : 'text-tertiary',
                            )}
                        >
                            {lt && !lt.ok
                                ? t('couriers.fraud.key_line_failed', {
                                      key: account.key_hint ?? '',
                                      error: lt.error ?? '',
                                  })
                                : t('couriers.fraud.key_line', {
                                      key: account.key_hint ?? '',
                                      ms: localizeDigits(lt?.latency_ms ?? 0),
                                  })}
                        </p>
                    ) : (
                        <p className="text-caption text-tertiary">
                            {t('couriers.fraud.not_connected')}
                        </p>
                    )}
                </div>
                {canManage ? (
                    <Button
                        size="sm"
                        variant={account ? 'secondary' : 'primary'}
                        leadingIcon={account ? <SlidersHorizontal /> : <Plus />}
                        onClick={() =>
                            onOpen({
                                courier: 'bdcourier',
                                name: 'BDCourier',
                                account,
                                mode: account ? 'edit' : 'connect',
                            })
                        }
                    >
                        {account
                            ? t('couriers.card.settings')
                            : t('couriers.fraud.connect')}
                    </Button>
                ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-md bg-subtle p-3 lg:grid-cols-4">
                <div className="flex flex-col gap-1">
                    <span className="text-caption text-tertiary">
                        {t('couriers.fraud.checks')}
                    </span>
                    <span className="text-body-sm font-medium text-primary tabular">
                        {formatNumber(stats.checks_this_month)} /{' '}
                        {formatNumber(stats.check_limit)}
                    </span>
                    <Progress
                        size="sm"
                        value={usage}
                        className="w-[120px]"
                        aria-label={t('couriers.fraud.checks')}
                    />
                </div>
                <div className="flex flex-col">
                    <span className="text-caption text-tertiary">
                        {t('couriers.fraud.risky_caught')}
                    </span>
                    <span className="text-body-sm font-medium text-danger-text tabular">
                        {t('couriers.fraud.people', {
                            count: stats.risky_caught,
                        })}
                    </span>
                </div>
                <div className="flex flex-col">
                    <span className="text-caption text-tertiary">
                        {t('couriers.fraud.saved')}
                    </span>
                    <span className="text-body-sm font-medium text-success-text tabular">
                        {formatBDT(stats.advance_saved_minor)}
                    </span>
                </div>
                <div className="flex flex-col">
                    <span className="text-caption text-tertiary">
                        {t('couriers.fraud.refusal')}
                    </span>
                    <span
                        className={cn(
                            'flex items-center gap-1 text-body-sm font-medium tabular',
                            stats.refusal_rate_before !== null &&
                                stats.refusal_rate_after !== null &&
                                stats.refusal_rate_after >
                                    stats.refusal_rate_before
                                ? 'text-danger-text'
                                : 'text-success-text',
                        )}
                    >
                        {stats.refusal_rate_before !== null
                            ? `${formatNumber(stats.refusal_rate_before)}%`
                            : '—'}
                        <ArrowRight className="size-3.5" aria-hidden />
                        {stats.refusal_rate_after !== null
                            ? `${formatNumber(stats.refusal_rate_after)}%`
                            : '—'}
                    </span>
                </div>
            </div>

            <div className="flex flex-col gap-4 lg:flex-row">
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                    <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                            <h3 className="text-label-lg text-primary">
                                {t('couriers.fraud.tiers_title')}
                            </h3>
                            <p className="text-caption text-tertiary">
                                {t('couriers.fraud.tiers_hint')}
                            </p>
                        </div>
                        <Switch
                            checked={settings.risk_check_enabled}
                            disabled={!canManage}
                            onCheckedChange={(v) =>
                                patch({ risk_check_enabled: v })
                            }
                            aria-label={t('couriers.fraud.enable')}
                        />
                    </div>
                    <ul
                        className={cn(
                            'flex flex-col gap-2',
                            !settings.risk_check_enabled && 'opacity-60',
                        )}
                    >
                        {TIERS.map(({ tier }) => (
                            <li
                                key={tier}
                                className="flex flex-wrap items-center gap-2.5 rounded-md border border-subtle px-2.5 py-2"
                            >
                                <Badge
                                    tone={TIER_BADGE[tier]}
                                    size="sm"
                                    className="w-[72px] justify-center"
                                >
                                    {t(`couriers.tiers.${tier}`)}
                                </Badge>
                                <span className="text-label text-primary tabular">
                                    {t(`couriers.tiers.range.${tier}`)}
                                </span>
                                <ArrowRight
                                    className="size-3.5 text-tertiary"
                                    aria-hidden
                                />
                                <span className="text-body-sm text-secondary">
                                    {t(`couriers.tiers.action.${tier}`)}
                                </span>
                            </li>
                        ))}
                    </ul>
                    <div className="flex flex-col gap-2 pt-1">
                        <Checkbox
                            checked={settings.new_customer_caution}
                            disabled={!canManage}
                            onCheckedChange={(v) =>
                                patch({ new_customer_caution: v === true })
                            }
                            label={t('couriers.fraud.new_caution')}
                        />
                        <Checkbox
                            checked={settings.show_risk_badge}
                            disabled={!canManage}
                            onCheckedChange={(v) =>
                                patch({ show_risk_badge: v === true })
                            }
                            label={t('couriers.fraud.show_badge')}
                        />
                        <Checkbox
                            checked={settings.block_reported}
                            disabled={!canManage}
                            onCheckedChange={(v) =>
                                patch({ block_reported: v === true })
                            }
                            label={t('couriers.fraud.block_reported')}
                        />
                    </div>
                </div>

                <aside className="flex w-full flex-col gap-3 self-start rounded-md bg-subtle p-4 lg:w-[320px]">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-label text-primary">
                            {t('couriers.fraud.sample')}
                        </span>
                        {sample ? (
                            <span className="font-mono text-caption text-secondary">
                                {sample.phone_local}
                            </span>
                        ) : null}
                    </div>
                    {sample ? (
                        <>
                            <div className="flex items-center gap-3 rounded-md bg-surface p-3">
                                <div className="flex flex-col">
                                    <span
                                        className={cn(
                                            'text-h2 font-semibold tabular',
                                            {
                                                success: 'text-success-text',
                                                warning: 'text-warning-text',
                                                danger: 'text-danger-text',
                                            }[rateTone(sample.success_rate)],
                                        )}
                                    >
                                        {sample.success_rate !== null
                                            ? `${formatNumber(sample.success_rate)}%`
                                            : '—'}
                                    </span>
                                    <span className="text-caption text-tertiary">
                                        {t('couriers.fraud.success_label')}
                                    </span>
                                </div>
                                <div className="flex min-w-0 flex-1 flex-col items-end gap-1.5">
                                    <span className="text-caption text-secondary">
                                        {t('couriers.fraud.totals', {
                                            total: sample.total_parcels,
                                            delivered: sample.delivered_parcels,
                                            cancelled: sample.cancelled_parcels,
                                        })}
                                    </span>
                                    <Badge
                                        tone={TIER_BADGE[sample.tier]}
                                        size="sm"
                                    >
                                        {t(
                                            `couriers.tiers.chip.${sample.tier}`,
                                        )}
                                    </Badge>
                                </div>
                            </div>
                            <ul className="flex flex-col gap-2">
                                {sample.couriers
                                    .filter((c) => c.total > 0)
                                    .slice(0, 3)
                                    .map((c) => (
                                        <li
                                            key={c.courier}
                                            className="flex items-center gap-2"
                                        >
                                            <CourierLogo
                                                courier={c.courier}
                                                name={c.name}
                                                size="md"
                                            />
                                            <Progress
                                                size="sm"
                                                value={
                                                    (c.delivered / c.total) *
                                                    100
                                                }
                                                tone={rateTone(
                                                    (c.delivered / c.total) *
                                                        100,
                                                )}
                                                className="flex-1"
                                                aria-label={c.name}
                                            />
                                            <span className="w-10 text-end text-caption text-secondary tabular">
                                                {formatNumber(c.delivered)}/
                                                {formatNumber(c.total)}
                                            </span>
                                        </li>
                                    ))}
                            </ul>
                            <p className="text-caption text-tertiary">
                                {t('couriers.fraud.source', {
                                    time: formatRelative(sample.checked_at),
                                })}
                            </p>
                        </>
                    ) : (
                        <p className="text-body-sm text-secondary">
                            {t('couriers.fraud.sample_empty')}
                        </p>
                    )}
                </aside>
            </div>
        </section>
    );
}

function RatesTable({ overview }: { overview: CouriersOverview }) {
    const t = useT();
    const byCourier = new Map<
        CourierCode,
        Partial<Record<Zone, CourierRate>>
    >();
    for (const r of overview.rates) {
        const row = byCourier.get(r.courier) ?? {};
        row[r.zone] = r;
        byCourier.set(r.courier, row);
    }
    const connected = overview.accounts.map((a) => a.courier);
    const couriers = [...byCourier.keys()]
        .filter((c) => connected.includes(c))
        .sort((a, b) => connected.indexOf(a) - connected.indexOf(b));
    const cheapest = Object.fromEntries(
        ZONES.map((z) => [
            z,
            Math.min(
                ...couriers.map(
                    (c) => byCourier.get(c)?.[z]?.charge_minor ?? Infinity,
                ),
            ),
        ]),
    ) as Record<Zone, number>;
    const names = Object.fromEntries(
        overview.accounts.map((a) => [a.courier, a.name]),
    );

    return (
        <section
            className="flex flex-col gap-4 rounded-lg border border-default bg-surface p-5 shadow-xs"
            aria-labelledby="rates"
        >
            <header>
                <h2 id="rates" className="text-title text-primary">
                    {t('couriers.rates.title')}
                </h2>
                <p className="text-body-sm text-secondary">
                    {t('couriers.rates.description')}
                </p>
            </header>
            {couriers.length === 0 ? (
                <p className="rounded-md bg-subtle px-3 py-3 text-body-sm text-secondary">
                    {t('couriers.rates.empty')}
                </p>
            ) : (
                <div className="overflow-x-auto rounded-md border border-default">
                    <table className="w-full min-w-[720px] text-start text-body-sm">
                        <thead className="bg-subtle text-label-sm text-secondary">
                            <tr>
                                <th
                                    scope="col"
                                    className="w-[180px] px-3 py-2 text-start font-medium"
                                >
                                    {t('couriers.rates.courier')}
                                </th>
                                {ZONES.map((z) => (
                                    <th
                                        key={z}
                                        scope="col"
                                        className="w-[124px] px-3 py-2 text-start font-medium"
                                    >
                                        {t(`couriers.zones.${z}`)}
                                    </th>
                                ))}
                                <th
                                    scope="col"
                                    className="w-[100px] px-3 py-2 text-start font-medium"
                                >
                                    {t('couriers.rates.cod')}
                                </th>
                                <th
                                    scope="col"
                                    className="px-3 py-2 text-start font-medium"
                                >
                                    {t('couriers.rates.pickup')}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {couriers.map((c) => {
                                const row = byCourier.get(c) ?? {};
                                const any = Object.values(row)[0];

                                return (
                                    <tr
                                        key={c}
                                        className="border-t border-default"
                                    >
                                        <td className="px-3 py-2.5">
                                            <span className="flex items-center gap-2">
                                                <CourierLogo
                                                    courier={c}
                                                    name={names[c] ?? c}
                                                    size="md"
                                                />
                                                <span className="text-label text-primary">
                                                    {names[c] ?? c}
                                                </span>
                                            </span>
                                        </td>
                                        {ZONES.map((z) => {
                                            const r = row[z];
                                            const best =
                                                r &&
                                                r.charge_minor ===
                                                    cheapest[z] &&
                                                couriers.length > 1;

                                            return (
                                                <td
                                                    key={z}
                                                    className={cn(
                                                        'px-3 py-2.5 tabular',
                                                        best
                                                            ? 'font-medium text-success-text'
                                                            : 'text-primary',
                                                    )}
                                                >
                                                    {r
                                                        ? formatBDT(
                                                              r.charge_minor,
                                                          )
                                                        : '—'}
                                                    {best ? (
                                                        <span
                                                            aria-label={t(
                                                                'couriers.rates.cheapest',
                                                            )}
                                                        >
                                                            ★
                                                        </span>
                                                    ) : null}
                                                </td>
                                            );
                                        })}
                                        <td className="px-3 py-2.5 text-primary tabular">
                                            {any
                                                ? `${formatNumber(any.cod_fee_bps / 100)}%`
                                                : '—'}
                                        </td>
                                        <td className="px-3 py-2.5 text-secondary">
                                            {any?.pickup_note ?? '—'}
                                            {any?.pickup_closed ? (
                                                <span className="text-danger-text">
                                                    {' '}
                                                    ·{' '}
                                                    {t('couriers.rates.closed')}
                                                </span>
                                            ) : null}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
            <p className="flex items-start gap-2 text-caption text-secondary">
                <Info
                    className="mt-0.5 size-3.5 shrink-0 text-info-text"
                    aria-hidden
                />
                {t('couriers.rates.note')}
            </p>
        </section>
    );
}

function BookingDefaults({
    settings: initial,
    canManage,
    onSaved,
}: {
    settings: CourierSettings;
    canManage: boolean;
    onSaved: () => void;
}) {
    const t = useT();
    const [settings, setSettings] = React.useState(initial);
    const [editing, setEditing] = React.useState<
        'pickup_address' | 'default_weight_grams' | 'delivery_note' | null
    >(null);
    React.useEffect(() => setSettings(initial), [initial]);

    const patch = async (p: Partial<CourierSettings>) => {
        const prev = settings;
        setSettings({ ...settings, ...p });
        try {
            await courierFetch(updateSettings.url(), {
                method: 'PATCH',
                body: p,
            });
            toast.success(t('couriers.defaults.saved'));
            onSaved();

            return true;
        } catch (e) {
            setSettings(prev);
            toast.error(e instanceof CourierApiError ? e.message : String(e));

            return false;
        }
    };

    const toggle = (
        key: 'auto_book_on_confirm' | 'fallback_enabled' | 'send_tracking_link',
        label: string,
        hint: string,
    ) => (
        <Row label={label} hint={hint}>
            <Switch
                checked={settings[key]}
                disabled={!canManage}
                onCheckedChange={(v) => patch({ [key]: v })}
                aria-label={label}
            />
        </Row>
    );
    const editBtn = (key: NonNullable<typeof editing>) =>
        canManage ? (
            <Button
                size="sm"
                variant="secondary"
                className="w-[140px]"
                onClick={() => setEditing(key)}
            >
                {t('couriers.defaults.edit')}
            </Button>
        ) : null;

    return (
        <section
            className="flex flex-col rounded-lg border border-default bg-surface p-5 shadow-xs"
            aria-labelledby="booking-defaults"
        >
            <header className="pb-2">
                <h2 id="booking-defaults" className="text-title text-primary">
                    {t('couriers.defaults.title')}
                </h2>
                <p className="text-body-sm text-secondary">
                    {t('couriers.defaults.description')}
                </p>
            </header>
            <div className="divide-y divide-[var(--border-default)]">
                {toggle(
                    'auto_book_on_confirm',
                    t('couriers.defaults.auto_book'),
                    t('couriers.defaults.auto_book_hint'),
                )}
                <Row
                    label={t('couriers.defaults.pickup')}
                    hint={
                        settings.pickup_address ??
                        t('couriers.defaults.not_set')
                    }
                >
                    {editBtn('pickup_address')}
                </Row>
                <Row
                    label={t('couriers.defaults.weight')}
                    hint={t('couriers.defaults.weight_value', {
                        kg: settings.default_weight_grams / 1000,
                    })}
                >
                    {editBtn('default_weight_grams')}
                </Row>
                <Row
                    label={t('couriers.defaults.note')}
                    hint={
                        settings.delivery_note
                            ? `"${settings.delivery_note}"`
                            : t('couriers.defaults.not_set')
                    }
                >
                    {editBtn('delivery_note')}
                </Row>
                {toggle(
                    'fallback_enabled',
                    t('couriers.defaults.fallback'),
                    t('couriers.defaults.fallback_hint'),
                )}
                {toggle(
                    'send_tracking_link',
                    t('couriers.defaults.tracking'),
                    t('couriers.defaults.tracking_hint'),
                )}
            </div>
            {editing ? (
                <EditDefault
                    field={editing}
                    settings={settings}
                    onClose={() => setEditing(null)}
                    onSave={async (p) => (await patch(p)) && setEditing(null)}
                />
            ) : null}
        </section>
    );
}

function EditDefault({
    field,
    settings,
    onClose,
    onSave,
}: {
    field: 'pickup_address' | 'default_weight_grams' | 'delivery_note';
    settings: CourierSettings;
    onClose: () => void;
    onSave: (p: Partial<CourierSettings>) => void;
}) {
    const t = useT();
    const [value, setValue] = React.useState(
        field === 'default_weight_grams'
            ? String(settings.default_weight_grams / 1000)
            : (settings[field] ?? ''),
    );
    const label = t(
        field === 'pickup_address'
            ? 'couriers.defaults.pickup'
            : field === 'default_weight_grams'
              ? 'couriers.defaults.weight'
              : 'couriers.defaults.note',
    );

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent size="sm">
                <DialogHeader>
                    <DialogTitle>{label}</DialogTitle>
                </DialogHeader>
                <DialogBody>
                    <Field label={label}>
                        {field === 'default_weight_grams' ? (
                            <Input
                                inputMode="decimal"
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                                trailing={
                                    <span className="text-body-sm text-secondary">
                                        {t('couriers.defaults.kg')}
                                    </span>
                                }
                            />
                        ) : (
                            <Textarea
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                                rows={3}
                                maxLength={500}
                            />
                        )}
                    </Field>
                </DialogBody>
                <DialogFooter>
                    <Button variant="ghost" onClick={onClose}>
                        {t('couriers.drawer.cancel')}
                    </Button>
                    <Button
                        onClick={() =>
                            onSave(
                                field === 'default_weight_grams'
                                    ? {
                                          default_weight_grams: Math.max(
                                              100,
                                              Math.round(
                                                  Number(
                                                      value.replace(
                                                          /[^\d.]/g,
                                                          '',
                                                      ),
                                                  ) * 1000,
                                              ) || 500,
                                          ),
                                      }
                                    : { [field]: value.trim() || null },
                            )
                        }
                    >
                        {t('couriers.defaults.save')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function Row({
    label,
    hint,
    children,
}: {
    label: string;
    hint: string;
    children: React.ReactNode;
}) {
    return (
        <div className="flex min-h-[69px] items-center gap-4 py-3">
            <div className="min-w-0 flex-1">
                <p className="text-label-lg text-primary">{label}</p>
                <p className="text-body-sm text-secondary">{hint}</p>
            </div>
            {children}
        </div>
    );
}

function PageSkeleton() {
    return (
        <div className="flex flex-col gap-6" aria-busy>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                    <KpiCard
                        key={i}
                        label={<Skeleton className="h-4 w-24" />}
                        value=""
                        loading
                    />
                ))}
            </div>
            {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-[148px] w-full rounded-lg" />
            ))}
            <Skeleton className="h-[320px] w-full rounded-lg" />
        </div>
    );
}

function PageError() {
    const t = useT();
    const [retrying, setRetrying] = React.useState(false);

    return (
        <ErrorState
            title={t('couriers.page.error')}
            retryLabel={t('couriers.risk.refresh')}
            retrying={retrying}
            onRetry={() => {
                setRetrying(true);
                router.reload({
                    only: ['couriers'],
                    onFinish: () => setRetrying(false),
                });
            }}
        />
    );
}
