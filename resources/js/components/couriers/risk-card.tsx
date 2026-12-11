import { Loader2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useT } from '@/i18n';
import { formatNumber, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CourierLogo } from './courier-logo';
import { TIER_BOX, TIER_TEXT, TIER_TONE } from './risk-utils';
import type { RiskCheck } from './types';
import { useRisk } from './use-risk';

/**
 * Inbox contact panel "কুরিয়ার ফ্রড স্কোর" card (Figma 33:29587).
 *
 *   <RiskCard contactId={contact.id} />           // or phone="01712345678"
 *
 * Shows the cached BDCourier check (runs one automatically when none is cached), top 3 couriers,
 * advice and a "BDCourier · time · Refresh" source row.
 */
export default function RiskCard({
    contactId,
    phone,
    contact,
    showTitle = true,
    className,
}: {
    contactId?: string | null;
    phone?: string | null;
    contact?: { id: string; phone?: string | null } | null;
    showTitle?: boolean;
    className?: string;
}) {
    const t = useT();
    const { risk, meta, loading, checking, error, refresh, check } = useRisk({
        contactId: contactId ?? contact?.id ?? null,
        phone: phone ?? contact?.phone ?? null,
    });

    if (meta && !meta.enabled && !risk) {
        return null;
    }

    return (
        <section
            className={cn('flex flex-col gap-2', className)}
            aria-busy={loading || checking}
        >
            {showTitle ? (
                <h3 className="text-overline text-tertiary text-overline-case">
                    {t('couriers.risk.title')}
                </h3>
            ) : null}
            {loading || (checking && !risk) ? (
                <Skeleton className="h-[168px] w-full rounded-md" />
            ) : risk ? (
                <RiskBox risk={risk} checking={checking} onRefresh={refresh} />
            ) : (
                <div className="flex flex-col gap-2 rounded-md border border-default bg-subtle p-3">
                    <p className="text-body-sm text-secondary">
                        {error ??
                            (meta?.has_phone === false
                                ? t('couriers.risk.no_phone')
                                : t('couriers.risk.not_checked'))}
                    </p>
                    {meta?.has_phone !== false ? (
                        <Button
                            size="xs"
                            variant="secondary"
                            onClick={check}
                            loading={checking}
                            className="self-start"
                        >
                            {t('couriers.risk.check_now')}
                        </Button>
                    ) : null}
                </div>
            )}
        </section>
    );
}

export function RiskBox({
    risk,
    checking,
    onRefresh,
}: {
    risk: RiskCheck;
    checking?: boolean;
    onRefresh?: () => void;
}) {
    const t = useT();
    const tone = TIER_TONE[risk.tier];
    const top = [...risk.couriers]
        .sort((a, b) => b.total - a.total)
        .slice(0, 3);
    const Icon = tone === 'success' ? ShieldCheck : ShieldAlert;

    return (
        <div
            className={cn(
                'flex flex-col gap-2 rounded-md border p-3',
                TIER_BOX[risk.tier],
            )}
        >
            <div className="flex items-center gap-2">
                <Icon
                    className={cn('size-4', TIER_TEXT[risk.tier])}
                    aria-hidden
                />
                <span className={cn('flex-1 text-label', TIER_TEXT[risk.tier])}>
                    {t(`couriers.risk.level.${risk.tier}`)}
                </span>
                {risk.success_rate !== null ? (
                    <span className="text-title text-primary tabular">
                        {formatNumber(risk.success_rate)}%
                    </span>
                ) : null}
            </div>
            {risk.total_parcels > 0 ? (
                <Progress
                    size="sm"
                    tone={tone}
                    value={risk.success_rate ?? 0}
                    label={
                        <span className="text-caption text-secondary">
                            {t('couriers.risk.success_rate')}
                        </span>
                    }
                    valueLabel={`${formatNumber(risk.delivered_parcels)}/${formatNumber(risk.total_parcels)}`}
                />
            ) : null}
            {top.length && risk.total_parcels > 0 ? (
                <div className="grid grid-cols-3 gap-2">
                    {top.map((c) => (
                        <div
                            key={c.courier}
                            className="flex flex-col items-start gap-1"
                        >
                            <CourierLogo
                                courier={c.courier}
                                name={c.name}
                                size="sm"
                            />
                            <span
                                className={cn(
                                    'text-label-sm tabular',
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
            <p className="text-caption text-secondary">
                {t('couriers.risk.advice_line', {
                    advice: t(`couriers.risk.advice.${risk.tier}`),
                })}
            </p>
            <SourceRow
                checkedAt={risk.checked_at}
                checking={checking}
                onRefresh={onRefresh}
            />
        </div>
    );
}

export function SourceRow({
    checkedAt,
    checking,
    onRefresh,
    suffix = false,
    className,
}: {
    checkedAt: string;
    checking?: boolean;
    onRefresh?: () => void;
    suffix?: boolean;
    className?: string;
}) {
    const t = useT();
    const time = formatRelative(checkedAt);

    return (
        <div
            className={cn(
                'flex items-center gap-1.5 border-t border-subtle pt-2',
                className,
            )}
        >
            <CourierLogo courier="bdcourier" name="BDCourier" size="xs" />
            <span className="flex-1 truncate text-caption text-tertiary">
                {suffix
                    ? t('couriers.risk.source_checked', { time })
                    : t('couriers.risk.source', { time })}
            </span>
            {checking ? (
                <Loader2
                    className="size-3.5 animate-spin text-tertiary"
                    aria-hidden
                />
            ) : null}
            {onRefresh ? (
                <Button
                    variant="link"
                    size="xs"
                    onClick={onRefresh}
                    disabled={checking}
                    className="text-caption"
                >
                    {t('couriers.risk.refresh')}
                </Button>
            ) : null}
        </div>
    );
}
