import { Link } from '@inertiajs/react';
import {
    CheckCircle2,
    ExternalLink,
    RefreshCw,
    Sparkles,
    Truck,
    XCircle,
} from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { ErrorState } from '@/components/ui/error-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toaster';
import { useT } from '@/i18n';
import {
    formatBDT,
    formatDateTime,
    localizeDigits,
    parseTakaToMinor,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { index as courierSettings } from '@/routes/couriers';
import {
    cancel as cancelRoute,
    sync as syncRoute,
} from '@/routes/couriers/consignments';
import {
    book as bookRoute,
    panel as panelRoute,
} from '@/routes/couriers/orders';
import { courierFetch, CourierApiError } from './api';
import { CourierLogo } from './courier-logo';
import type {
    Consignment,
    CourierCode,
    CourierOption,
    OrderCourierPanelData,
} from './types';

type OrderLike = { id: string; status?: string; total_minor?: number };

const WEIGHTS = [500, 1000, 2000, 3000, 5000] as const;

/**
 * Order detail courier card (Figma 33:45829 + choose-courier modal 119:7466): book with the suggested / chosen
 * courier, then track (status timeline, refresh) and cancel. Mounted by Commerce through CourierPanelSlot.
 */
export function CourierPanel({
    order,
    onChanged,
}: {
    order: OrderLike;
    onChanged?: () => void;
}) {
    const t = useT();
    const [data, setData] = React.useState<OrderCourierPanelData | null>(null);
    const [error, setError] = React.useState<string | null>(null);
    const [loading, setLoading] = React.useState(true);

    const load = React.useCallback(() => {
        setLoading(true);
        setError(null);
        courierFetch<{ data: OrderCourierPanelData }>(panelRoute.url(order.id))
            .then((r) => setData(r.data))
            .catch((e) =>
                setError(e instanceof CourierApiError ? e.message : String(e)),
            )
            .finally(() => setLoading(false));
    }, [order.id]);

    React.useEffect(load, [load, order.status]);

    const shell = (children: React.ReactNode) => (
        <section
            className="flex flex-col gap-4 rounded-lg border border-default bg-surface p-5 shadow-xs"
            aria-busy={loading}
        >
            <header className="flex flex-col gap-0.5">
                <h3 className="text-title text-primary">
                    {t('couriers.panel.title')}
                </h3>
                <p className="text-caption text-tertiary">
                    {data?.defaults.send_tracking_link === false
                        ? t('couriers.panel.description_no_link')
                        : t('couriers.panel.description')}
                </p>
            </header>
            {children}
        </section>
    );

    if (loading && !data) {
        return shell(
            <div className="flex flex-col gap-3">
                <Skeleton className="h-16 w-full rounded-md" />
                <Skeleton className="h-10 w-full rounded-md" />
                <Skeleton className="h-12 w-full rounded-md" />
            </div>,
        );
    }
    if (error && !data) {
        return shell(
            <ErrorState
                size="sm"
                title={t('couriers.errors.generic')}
                description={error}
                onRetry={load}
                retryLabel={t('couriers.risk.refresh')}
            />,
        );
    }
    if (!data) {
        return null;
    }

    const active = data.consignments.find(
        (c) => !['failed', 'cancelled'].includes(c.status),
    );
    const changed = () => {
        load();
        onChanged?.();
    };

    return shell(
        <>
            {data.consignments
                .filter((c) => c !== active && c.status === 'failed')
                .slice(0, 1)
                .map((c) => (
                    <p
                        key={c.id}
                        className="rounded-md bg-danger-subtle px-3 py-2 text-body-sm text-danger-text"
                    >
                        {t('couriers.panel.failed', { error: c.error ?? '' })}
                    </p>
                ))}
            {active ? (
                <Tracking consignment={active} onChanged={changed} />
            ) : (
                <BookingForm data={data} onBooked={changed} />
            )}
        </>,
    );
}

export default CourierPanel;

function BookingForm({
    data,
    onBooked,
}: {
    data: OrderCourierPanelData;
    onBooked: () => void;
}) {
    const t = useT();
    const connected = data.options.filter((o) => o.available);
    const initial = data.suggestion.courier ?? connected[0]?.courier ?? null;
    const [courier, setCourier] = React.useState<CourierCode | null>(initial);
    const [cod, setCod] = React.useState(
        formatBDT(data.cod_minor, undefined, { symbol: false }),
    );
    const [weight, setWeight] = React.useState(
        String(WEIGHTS.find((w) => w >= data.defaults.weight_grams) ?? 500),
    );
    const [type, setType] = React.useState('home');
    const [note, setNote] = React.useState(data.defaults.note ?? '');
    const [busy, setBusy] = React.useState(false);
    const [choosing, setChoosing] = React.useState(false);
    const [confirmHold, setConfirmHold] = React.useState(false);
    const [errors, setErrors] = React.useState<Record<string, string[]>>({});

    const option = data.options.find((o) => o.courier === courier) ?? null;

    if (!data.bookable) {
        return (
            <p className="rounded-md bg-subtle px-3 py-2 text-body-sm text-secondary">
                {t('couriers.panel.not_bookable')}
            </p>
        );
    }
    if (!connected.length) {
        return (
            <div className="flex flex-col items-start gap-2 rounded-md bg-subtle p-3">
                <p className="text-body-sm text-secondary">
                    {t('couriers.panel.none_connected')}
                </p>
                <Button asChild size="sm" variant="secondary">
                    <Link href={courierSettings.url()}>
                        {t('couriers.panel.connect_link')}
                    </Link>
                </Button>
            </div>
        );
    }

    const submit = async (force = false) => {
        if (!courier) {
            return;
        }
        setBusy(true);
        setErrors({});
        try {
            await courierFetch(bookRoute.url(data.order_id), {
                method: 'POST',
                body: {
                    courier,
                    cod_minor: parseTakaToMinor(cod) ?? data.cod_minor,
                    weight_grams: Number(weight),
                    delivery_type: type,
                    note: note || null,
                    force,
                },
            });
            toast.success(
                t('couriers.panel.booked_toast', {
                    courier: option?.name ?? courier,
                }),
            );
            onBooked();
        } catch (e) {
            if (e instanceof CourierApiError && e.code === 'RISK_HOLD') {
                setConfirmHold(true);
            } else if (e instanceof CourierApiError) {
                setErrors(e.errors);
                toast.error(e.message);
            }
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-3 rounded-md border border-control p-2.5">
                    {option ? (
                        <CourierLogo
                            courier={option.courier}
                            name={option.name}
                            size="lg"
                            variant="icon"
                        />
                    ) : null}
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-label text-primary">
                            {option?.name}
                            {option?.suggested ? (
                                <span className="text-brand-text">
                                    {' '}
                                    · {t('couriers.panel.ai_suggestion')}
                                </span>
                            ) : null}
                        </p>
                        {option ? <OptionMeta option={option} /> : null}
                    </div>
                    <Button
                        variant="link"
                        size="xs"
                        onClick={() => setChoosing(true)}
                    >
                        {t('couriers.panel.change')}
                    </Button>
                </div>
                <p className="text-caption text-tertiary">
                    {t('couriers.panel.connected_count', {
                        count: data.connected_count,
                    })}
                </p>
            </div>

            <Field
                label={t('couriers.panel.cod')}
                hint={t('couriers.panel.cod_hint', {
                    total: formatBDT(data.total_minor),
                })}
                error={errors.cod_minor?.[0]}
            >
                <Input
                    value={cod}
                    onChange={(e) => setCod(e.target.value)}
                    inputMode="decimal"
                    leadingIcon={
                        <span className="text-body text-secondary">৳</span>
                    }
                />
            </Field>
            <div className="grid grid-cols-2 gap-3">
                <Field label={t('couriers.panel.weight')}>
                    {(ids) => (
                        <Select value={weight} onValueChange={setWeight}>
                            <SelectTrigger id={ids.id}>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {WEIGHTS.map((w) => (
                                    <SelectItem key={w} value={String(w)}>
                                        {t(`couriers.panel.weights.w${w}`)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                </Field>
                <Field label={t('couriers.panel.delivery_type')}>
                    {(ids) => (
                        <Select value={type} onValueChange={setType}>
                            <SelectTrigger id={ids.id}>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {['home', 'point', 'express'].map((d) => (
                                    <SelectItem key={d} value={d}>
                                        {t(
                                            `couriers.panel.delivery_types.${d}`,
                                        )}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                </Field>
            </div>
            <Field label={t('couriers.panel.note')} error={errors.note?.[0]}>
                <Input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={500}
                />
            </Field>
            <Button
                size="lg"
                block
                leadingIcon={<Truck />}
                loading={busy}
                disabled={!courier}
                onClick={() => submit()}
            >
                {busy
                    ? t('couriers.panel.booking')
                    : t('couriers.panel.book', { courier: option?.name ?? '' })}
            </Button>
            {option ? (
                <p className="flex items-center gap-1.5 text-caption text-secondary">
                    <CheckCircle2
                        className="size-3.5 text-success-text"
                        aria-hidden
                    />
                    {option.balance_formatted
                        ? t('couriers.panel.api_ok_balance', {
                              courier: option.name,
                              balance: option.balance_formatted,
                          })
                        : t('couriers.panel.api_ok', { courier: option.name })}
                </p>
            ) : null}

            <ChooseCourierDialog
                open={choosing}
                onOpenChange={setChoosing}
                options={data.options}
                value={courier}
                onSelect={(c) => {
                    setCourier(c);
                    setChoosing(false);
                }}
            />
            <Dialog open={confirmHold} onOpenChange={setConfirmHold}>
                <DialogContent size="sm">
                    <DialogHeader>
                        <DialogTitle>
                            {t('couriers.panel.risk_hold')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('couriers.errors.risk_hold')}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="ghost"
                            onClick={() => setConfirmHold(false)}
                        >
                            {t('couriers.panel.keep')}
                        </Button>
                        <Button
                            variant="danger"
                            onClick={() => {
                                setConfirmHold(false);
                                void submit(true);
                            }}
                        >
                            {t('couriers.panel.book_anyway')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function OptionMeta({ option }: { option: CourierOption }) {
    const t = useT();
    const parts = [
        option.charge_minor !== null
            ? t('couriers.panel.option_meta', {
                  charge: formatBDT(option.charge_minor),
                  eta: localizeDigits(option.eta),
              })
            : null,
        option.customer_record
            ? t('couriers.panel.customer_record', {
                  delivered: option.customer_record.delivered,
                  total: option.customer_record.total,
              })
            : null,
    ].filter(Boolean);

    return (
        <p className="truncate text-caption text-secondary">
            {parts.join(' · ')}
        </p>
    );
}

function ChooseCourierDialog({
    open,
    onOpenChange,
    options,
    value,
    onSelect,
}: {
    open: boolean;
    onOpenChange: (v: boolean) => void;
    options: CourierOption[];
    value: CourierCode | null;
    onSelect: (c: CourierCode) => void;
}) {
    const t = useT();

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="lg">
                <DialogHeader>
                    <DialogTitle>{t('couriers.panel.choose')}</DialogTitle>
                    <DialogDescription>
                        {t('couriers.panel.choose_description')}
                    </DialogDescription>
                </DialogHeader>
                <DialogBody>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {options.map((o) => {
                            const selected = o.courier === value;
                            const disabled = !o.available;

                            return (
                                <button
                                    key={o.courier}
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => onSelect(o.courier)}
                                    aria-pressed={selected}
                                    className={cn(
                                        'flex flex-col gap-2 rounded-md border p-3 text-start transition-colors outline-none focus-visible:shadow-focus',
                                        selected
                                            ? 'border-brand bg-brand-subtle'
                                            : 'border-default hover:bg-hover',
                                        disabled &&
                                            'cursor-not-allowed opacity-60 hover:bg-transparent',
                                    )}
                                >
                                    <div className="flex items-center gap-2">
                                        <CourierLogo
                                            courier={o.courier}
                                            name={o.name}
                                            size="lg"
                                            variant="icon"
                                        />
                                        <span className="flex-1 text-label text-primary">
                                            {o.name}
                                        </span>
                                        {o.suggested ? (
                                            <Badge
                                                tone="brand"
                                                size="sm"
                                                icon={<Sparkles />}
                                            >
                                                {t(
                                                    'couriers.panel.ai_suggestion',
                                                )}
                                            </Badge>
                                        ) : o.cheapest ? (
                                            <Badge tone="success" size="sm">
                                                {t('couriers.panel.cheapest')}
                                            </Badge>
                                        ) : null}
                                    </div>
                                    {!o.connected ? (
                                        <span className="text-caption text-tertiary">
                                            {t('couriers.panel.not_connected')}
                                        </span>
                                    ) : !o.service_area ? (
                                        <span className="text-caption text-tertiary">
                                            {t('couriers.panel.no_service')}
                                        </span>
                                    ) : o.status !== 'connected' ? (
                                        <span className="text-caption text-danger-text">
                                            {t(
                                                `couriers.account_status.${o.status}`,
                                            )}
                                        </span>
                                    ) : (
                                        <OptionMeta option={o} />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </DialogBody>
            </DialogContent>
        </Dialog>
    );
}

function Tracking({
    consignment: c,
    onChanged,
}: {
    consignment: Consignment;
    onChanged: () => void;
}) {
    const t = useT();
    const [syncing, setSyncing] = React.useState(false);
    const [cancelOpen, setCancelOpen] = React.useState(false);
    const [cancelling, setCancelling] = React.useState(false);
    const events = [...(c.events ?? [])].sort((a, b) =>
        b.occurred_at.localeCompare(a.occurred_at),
    );
    const final = c.status === 'delivered' || c.status === 'partial_delivered';
    const bad = c.status === 'returned' || c.status === 'hold';

    const sync = async () => {
        setSyncing(true);
        try {
            await courierFetch(syncRoute.url(c.id), {
                method: 'POST',
                body: {},
            });
            toast.success(t('couriers.panel.synced_toast'));
            onChanged();
        } catch (e) {
            toast.error(e instanceof Error ? e.message : String(e));
        } finally {
            setSyncing(false);
        }
    };
    const cancel = async () => {
        setCancelling(true);
        try {
            await courierFetch(cancelRoute.url(c.id), {
                method: 'POST',
                body: {},
            });
            toast.success(t('couriers.panel.cancelled_toast'));
            setCancelOpen(false);
            onChanged();
        } catch (e) {
            toast.error(e instanceof Error ? e.message : String(e));
        } finally {
            setCancelling(false);
        }
    };

    return (
        <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3 rounded-md border border-default p-3">
                <CourierLogo
                    courier={c.courier}
                    name={c.courier_name}
                    size="lg"
                    variant="icon"
                />
                <div className="min-w-0 flex-1">
                    <p className="truncate text-label text-primary">
                        {t('couriers.panel.booked_title', {
                            courier: c.courier_name,
                            code: c.tracking_code ?? c.consignment_id ?? '',
                        })}
                    </p>
                    <p className="text-caption text-secondary">
                        {[
                            t('couriers.panel.cod_amount', {
                                amount: formatBDT(c.cod_amount_minor),
                            }),
                            c.delivery_charge_minor !== null
                                ? t('couriers.panel.charge', {
                                      amount: formatBDT(
                                          c.delivery_charge_minor,
                                      ),
                                  })
                                : null,
                            t(
                                `couriers.panel.via.${c.booked_via === 'auto' ? 'auto' : 'manual'}`,
                            ),
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </p>
                </div>
                <Badge
                    tone={final ? 'success' : bad ? 'danger' : 'info'}
                    size="sm"
                    dot
                >
                    {t(`couriers.status.${c.status}`)}
                </Badge>
            </div>

            <div className="flex flex-col gap-2">
                <h4 className="text-overline text-tertiary text-overline-case">
                    {t('couriers.panel.timeline')}
                </h4>
                <ol className="flex flex-col">
                    {events.map((e, i) => (
                        <li
                            key={e.id}
                            className="relative flex gap-3 pb-3 last:pb-0"
                        >
                            {i < events.length - 1 ? (
                                <span
                                    className="absolute top-3 left-[5px] h-full w-px bg-[var(--border-default)]"
                                    aria-hidden
                                />
                            ) : null}
                            <span
                                className={cn(
                                    'relative mt-1 size-2.5 shrink-0 rounded-full',
                                    i === 0 ? 'bg-brand' : 'bg-muted',
                                )}
                                aria-hidden
                            />
                            <div className="min-w-0 flex-1">
                                <p
                                    className={cn(
                                        'text-label',
                                        i === 0
                                            ? 'text-primary'
                                            : 'text-secondary',
                                    )}
                                >
                                    {t(`couriers.status.${e.status}`)}
                                </p>
                                <p className="text-caption text-tertiary">
                                    {formatDateTime(e.occurred_at)} ·{' '}
                                    {t(
                                        `couriers.panel.event_source.${e.source}`,
                                    )}
                                    {e.note ? ` · ${e.note}` : ''}
                                </p>
                            </div>
                        </li>
                    ))}
                </ol>
            </div>

            <div className="flex flex-wrap gap-2">
                {c.tracking_url ? (
                    <Button
                        asChild
                        size="sm"
                        variant="secondary"
                        leadingIcon={<ExternalLink />}
                    >
                        <a
                            href={c.tracking_url}
                            target="_blank"
                            rel="noreferrer"
                        >
                            {t('couriers.panel.track')}
                        </a>
                    </Button>
                ) : null}
                {!c.is_final ? (
                    <Button
                        size="sm"
                        variant="ghost"
                        leadingIcon={<RefreshCw />}
                        loading={syncing}
                        onClick={sync}
                    >
                        {t('couriers.panel.refresh')}
                    </Button>
                ) : null}
                {c.can_cancel ? (
                    <Button
                        size="sm"
                        variant="danger-ghost"
                        leadingIcon={<XCircle />}
                        onClick={() => setCancelOpen(true)}
                    >
                        {t('couriers.panel.cancel')}
                    </Button>
                ) : null}
            </div>

            <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
                <DialogContent size="sm">
                    <DialogHeader>
                        <DialogTitle>
                            {t('couriers.panel.cancel_confirm')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('couriers.panel.cancel_body')}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="ghost"
                            onClick={() => setCancelOpen(false)}
                        >
                            {t('couriers.panel.keep')}
                        </Button>
                        <Button
                            variant="danger"
                            loading={cancelling}
                            onClick={cancel}
                        >
                            {t('couriers.panel.cancel')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
