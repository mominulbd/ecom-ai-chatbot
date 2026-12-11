import * as React from 'react';
import {
    CheckCircle2,
    RotateCcw,
    ShieldAlert,
    ShieldCheck,
    Sparkles,
    Truck,
    XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useT } from '@/i18n';
import { formatNumber, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CourierLogo } from './courier-logo';
import { RiskBox, SourceRow } from './risk-card';
import {
    rateTone,
    TIER_BADGE,
    TIER_BOX,
    TIER_TEXT,
    TIER_TONE,
} from './risk-utils';
import type { RiskCheck } from './types';
import { useRisk } from './use-risk';

type ContactLike = {
    id?: string | null;
    phone?: string | null;
    phone_local?: string | null;
} | null;

/**
 * Customer courier history (BDCourier) for orders.
 *
 * - `variant="full"` (default): the New / edit order panel (Figma 100:6634) — overall success, totals,
 *   per-courier cards and advice.
 * - `variant="compact"`: the order detail customer card risk row (Figma 33:45713) — risk strip, 3 courier tiles
 *   and the "BDCourier · time · Refresh" source row.
 *
 * Pass `contact` (uses its cached check) or just `phone` (new order before a contact exists).
 */
export function CourierHistory({
    contact,
    phone,
    variant = 'auto',
    className,
}: {
    contact: ContactLike;
    phone?: string | null;
    /** `auto` (default): the inbox-style risk card in narrow containers (< 480px, e.g. the inbox contact panel), else `full`. */
    variant?: 'auto' | 'full' | 'compact' | 'card';
    className?: string;
}) {
    const t = useT();
    const ph = phone ?? contact?.phone ?? null;
    const sameAsContact =
        !phone || phone === contact?.phone || phone === contact?.phone_local;
    const { risk, meta, loading, checking, error, refresh, check } = useRisk({
        contactId: sameAsContact ? (contact?.id ?? null) : null,
        phone: ph,
    });
    const ref = React.useRef<HTMLDivElement>(null);
    const [narrow, setNarrow] = React.useState(false);
    React.useLayoutEffect(() => {
        const el = ref.current?.parentElement;
        if (!el || variant !== 'auto') {
            return;
        }
        const ro = new ResizeObserver(([e]) =>
            setNarrow(e.contentRect.width < 480),
        );
        ro.observe(el);

        return () => ro.disconnect();
    }, [variant]);
    const mode = variant === 'auto' ? (narrow ? 'card' : 'full') : variant;

    return (
        <div ref={ref} className="contents">
            {render()}
        </div>
    );

    function render() {
        if (meta && !meta.enabled && !risk) {
            return null;
        }

        if (loading || (checking && !risk)) {
            return (
                <Skeleton
                    className={cn(
                        'w-full rounded-lg',
                        mode === 'full' ? 'h-64' : 'h-32',
                        className,
                    )}
                />
            );
        }

        if (!risk) {
            return (
                <div
                    className={cn(
                        'flex items-center gap-3 rounded-lg border border-default bg-surface p-4',
                        className,
                    )}
                >
                    <Truck className="size-5 text-tertiary" aria-hidden />
                    <p className="flex-1 text-body-sm text-secondary">
                        {error ??
                            (ph
                                ? t('couriers.risk.not_checked')
                                : t('couriers.risk.no_phone'))}
                    </p>
                    {ph ? (
                        <Button
                            size="sm"
                            variant="secondary"
                            onClick={check}
                            loading={checking}
                        >
                            {t('couriers.risk.check_now')}
                        </Button>
                    ) : null}
                </div>
            );
        }

        if (mode === 'card') {
            // The host (inbox contact panel) renders the "কুরিয়ার ফ্রড স্কোর" section title.
            return (
                <RiskBox risk={risk} checking={checking} onRefresh={refresh} />
            );
        }

        return mode === 'compact' ? (
            <Compact
                risk={risk}
                checking={checking}
                onRefresh={refresh}
                className={className}
            />
        ) : (
            <Full
                risk={risk}
                checking={checking}
                onRefresh={refresh}
                className={className}
            />
        );
    }
}

export default CourierHistory;

function Compact({
    risk,
    checking,
    onRefresh,
    className,
}: {
    risk: RiskCheck;
    checking: boolean;
    onRefresh: () => void;
    className?: string;
}) {
    const t = useT();
    const top = [...risk.couriers]
        .sort((a, b) => b.total - a.total)
        .slice(0, 3);
    const Icon = TIER_TONE[risk.tier] === 'success' ? ShieldCheck : ShieldAlert;

    return (
        <div className={cn('flex flex-col gap-2', className)}>
            <div
                className={cn(
                    'flex items-center gap-2 rounded-md px-3 py-2',
                    TIER_BOX[risk.tier],
                    'border-0',
                )}
            >
                <Icon
                    className={cn('size-4', TIER_TEXT[risk.tier])}
                    aria-hidden
                />
                <span className={cn('flex-1 text-label', TIER_TEXT[risk.tier])}>
                    {risk.success_rate !== null
                        ? t('couriers.risk.bd_success', {
                              rate: risk.success_rate,
                              level: t(`couriers.risk.level.${risk.tier}`),
                          })
                        : t(`couriers.risk.level.${risk.tier}`)}
                </span>
                <span className="text-caption text-secondary">
                    {t('couriers.risk.couriers_count', {
                        count: risk.couriers_checked,
                    })}
                </span>
            </div>
            {risk.total_parcels > 0 ? (
                <div className="grid grid-cols-3 gap-2">
                    {top.map((c) => (
                        <div
                            key={c.courier}
                            className="flex flex-col items-center gap-1 rounded-md bg-subtle px-2 py-2"
                        >
                            <CourierLogo
                                courier={c.courier}
                                name={c.name}
                                size="sm"
                            />
                            <span
                                className={cn(
                                    'text-label tabular',
                                    c.total && c.delivered / c.total < 0.5
                                        ? 'text-danger-text'
                                        : 'text-primary',
                                )}
                            >
                                {formatNumber(c.delivered)}/
                                {formatNumber(c.total)}
                            </span>
                        </div>
                    ))}
                </div>
            ) : null}
            <SourceRow
                checkedAt={risk.checked_at}
                checking={checking}
                onRefresh={onRefresh}
                suffix
                className="border-t-0 pt-0"
            />
        </div>
    );
}

function Full({
    risk,
    checking,
    onRefresh,
    className,
}: {
    risk: RiskCheck;
    checking: boolean;
    onRefresh: () => void;
    className?: string;
}) {
    const t = useT();
    const tone = TIER_TONE[risk.tier];
    const returned = risk.cancelled_parcels;

    return (
        <section
            className={cn(
                'flex flex-col gap-4 rounded-lg border border-default bg-surface p-4 shadow-xs',
                className,
            )}
        >
            <header className="flex flex-wrap items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-subtle text-brand-text">
                    <Truck className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-title text-primary">
                            {t('couriers.history.title')}
                        </h3>
                        <span className="font-mono text-body-sm text-secondary">
                            {risk.phone_local}
                        </span>
                    </div>
                    <p className="text-caption text-tertiary">
                        {t('couriers.history.fetched', {
                            count: risk.couriers_checked,
                            time: formatRelative(risk.checked_at),
                        })}
                    </p>
                </div>
                <Badge tone={TIER_BADGE[risk.tier]} size="md" dot>
                    {t(`couriers.risk.level.${risk.tier}`)}
                </Badge>
                <Button
                    size="sm"
                    variant="secondary"
                    leadingIcon={<RotateCcw />}
                    onClick={onRefresh}
                    loading={checking}
                >
                    {t('couriers.risk.recheck')}
                </Button>
            </header>

            <div
                className={cn(
                    'flex flex-col gap-3 rounded-md p-3 sm:flex-row sm:items-center',
                    TIER_BOX[risk.tier],
                    'border-0',
                )}
            >
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex items-baseline gap-2">
                        <span className="text-caption text-secondary">
                            {t('couriers.history.overall')}
                        </span>
                        <span
                            className={cn(
                                'text-h3 font-semibold tabular',
                                TIER_TEXT[risk.tier],
                            )}
                        >
                            {risk.success_rate !== null
                                ? `${formatNumber(risk.success_rate)}%`
                                : '—'}
                        </span>
                        <span className="text-caption text-secondary">
                            {t('couriers.history.delivered_ok')}
                        </span>
                    </div>
                    <Progress
                        size="sm"
                        tone={tone}
                        value={risk.success_rate ?? 0}
                        aria-label={t('couriers.history.overall')}
                    />
                    <p className="text-caption text-secondary">
                        {t('couriers.history.found_in', {
                            count: risk.couriers_checked,
                            found: risk.couriers_with_records,
                        })}
                    </p>
                </div>
                <div className="grid grid-cols-4 gap-2">
                    <Stat
                        value={risk.total_parcels}
                        label={t('couriers.history.total_orders')}
                    />
                    <Stat
                        value={risk.delivered_parcels}
                        label={t('couriers.history.success')}
                    />
                    <Stat
                        value={returned}
                        label={t('couriers.history.returned')}
                        danger={returned > 0}
                    />
                    <Stat value={0} label={t('couriers.history.cancelled')} />
                </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {risk.couriers.map((c) => {
                    const rate = c.total
                        ? Math.round((c.delivered / c.total) * 100)
                        : null;

                    return (
                        <div
                            key={c.courier}
                            className="flex flex-col gap-2 rounded-md border border-default p-3"
                        >
                            <div className="flex items-center gap-2">
                                <CourierLogo
                                    courier={c.courier}
                                    name={c.name}
                                    size="lg"
                                    variant="icon"
                                />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-label text-primary">
                                        {c.name}
                                    </p>
                                    <p className="text-caption text-tertiary">
                                        {c.total
                                            ? t('couriers.history.parcels', {
                                                  count: c.total,
                                              })
                                            : t('couriers.history.no_record')}
                                    </p>
                                </div>
                            </div>
                            {c.total ? (
                                <>
                                    <div className="flex items-center gap-2">
                                        <Progress
                                            size="sm"
                                            tone={rateTone(rate)}
                                            value={rate ?? 0}
                                            className="flex-1"
                                            aria-label={c.name}
                                        />
                                        <span className="text-label-sm text-primary tabular">
                                            {formatNumber(rate ?? 0)}%
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3 text-caption text-secondary">
                                        <span className="flex items-center gap-1">
                                            <CheckCircle2
                                                className="size-3.5 text-success-text"
                                                aria-hidden
                                            />
                                            {t('couriers.history.ok_count', {
                                                count: c.delivered,
                                            })}
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <XCircle
                                                className="size-3.5 text-danger-text"
                                                aria-hidden
                                            />
                                            {t(
                                                'couriers.history.return_count',
                                                { count: c.cancelled },
                                            )}
                                        </span>
                                    </div>
                                </>
                            ) : null}
                        </div>
                    );
                })}
            </div>

            <div className="flex items-start gap-2 rounded-md bg-accent-subtle px-3 py-2">
                <Sparkles
                    className="mt-0.5 size-4 shrink-0 text-accent-text"
                    aria-hidden
                />
                <p className="text-body-sm text-primary">
                    {t('couriers.risk.advice_line', {
                        advice: t(`couriers.risk.advice.${risk.tier}`),
                    })}
                </p>
            </div>
        </section>
    );
}

function Stat({
    value,
    label,
    danger,
}: {
    value: number;
    label: string;
    danger?: boolean;
}) {
    return (
        <div className="flex min-w-16 flex-col items-center rounded-md bg-surface px-2 py-1.5">
            <span
                className={cn(
                    'text-title tabular',
                    danger ? 'text-danger-text' : 'text-primary',
                )}
            >
                {formatNumber(value)}
            </span>
            <span className="text-caption text-tertiary">{label}</span>
        </div>
    );
}
