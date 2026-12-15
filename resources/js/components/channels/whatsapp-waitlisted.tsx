import { Link } from '@inertiajs/react';
import {
    AlertTriangle,
    Bell,
    CheckCircle2,
    Clock,
    Loader,
    Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { getLocale, useT } from '@/i18n';
import {
    formatDate,
    formatDateTime,
    formatNumber,
    formatTime,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import billingRoutes from '@/routes/billing';
import { edit as notificationSettings } from '@/routes/workspace/settings/notifications';

/** WhatsappSlotStatusResource (GET channels/whatsapp/slot). */
export type WhatsappSlotStatus = {
    can_start: boolean;
    cap: number;
    used: number;
    free: number;
    next_free_at: string | null;
    waiting_total: number;
    /** When this workspace would get a slot (its place, or the place it would get by joining now). */
    estimated_at: string | null;
    priority: 'paid' | 'pilot' | 'trial';
    reserve_hours: number;
    entry: {
        id: string;
        status: 'waiting' | 'reserved';
        position: number | null;
        requested_at: string;
        reserved_until: string | null;
        estimated_at: string | null;
    } | null;
};

function weekdayTime(iso: string): string {
    const locale = getLocale();
    const weekday = new Intl.DateTimeFormat(
        locale === 'bn' ? 'bn-BD' : 'en-GB',
        { weekday: 'long', timeZone: 'Asia/Dhaka' },
    ).format(new Date(iso));

    return `${weekday}, ${formatTime(iso)}`;
}

/**
 * Connect WhatsApp · State: Waitlisted (slots full) — Figma 34:140327. Shown inside the WhatsApp signup
 * dialog when Meta's weekly onboarding slots are used up and the workspace holds no reservation.
 */
export function WhatsappWaitlisted({
    status,
    busy,
    onJoin,
    onLeave,
}: {
    status: WhatsappSlotStatus;
    busy: boolean;
    onJoin: () => void;
    onLeave: () => void;
}) {
    const t = useT();
    const entry = status.entry;
    const joined = entry !== null;
    // Not queued yet: the place they would get if they joined now.
    const position = entry?.position ?? status.waiting_total + 1;
    const estimate = status.estimated_at;

    const steps = [
        joined
            ? {
                  icon: CheckCircle2,
                  tone: 'text-success',
                  title: t('whatsapp_slots.waitlisted.step_joined'),
                  hint: formatDateTime(entry.requested_at),
              }
            : {
                  icon: CheckCircle2,
                  tone: 'text-tertiary',
                  title: t('whatsapp_slots.waitlisted.step_join'),
                  hint: t('whatsapp_slots.waitlisted.step_join_hint'),
              },
        {
            icon: Loader,
            tone: 'text-brand',
            title: t('whatsapp_slots.waitlisted.step_reserve'),
            hint: t('whatsapp_slots.waitlisted.step_reserve_hint', {
                hours: status.reserve_hours,
            }),
        },
        {
            icon: AlertTriangle,
            tone: 'text-warning',
            title: t('whatsapp_slots.waitlisted.step_signup'),
            hint: t('whatsapp_slots.waitlisted.step_signup_hint'),
        },
    ];

    const kpis = [
        {
            label: t('whatsapp_slots.waitlisted.position'),
            value: `#${formatNumber(position)}`,
            hint: joined
                ? t('whatsapp_slots.waitlisted.position_total', {
                      count: status.waiting_total,
                  })
                : t('whatsapp_slots.waitlisted.position_projected'),
        },
        {
            label: t('whatsapp_slots.waitlisted.estimate'),
            value: estimate
                ? formatDate(estimate, undefined, { withYear: false })
                : '—',
            hint: estimate
                ? weekdayTime(estimate)
                : t('whatsapp_slots.waitlisted.estimate_unknown'),
        },
        {
            label: t('whatsapp_slots.waitlisted.priority'),
            value: t(`whatsapp_slots.priorities.${status.priority}`),
            hint: t('whatsapp_slots.waitlisted.priority_order'),
        },
    ];

    return (
        <div className="flex flex-col gap-4 p-6">
            <div className="flex items-center gap-4 pe-10">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-info-subtle text-info">
                    <Clock aria-hidden className="size-6" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <DialogTitle className="text-h4 text-primary">
                        {t(
                            joined
                                ? 'whatsapp_slots.waitlisted.title'
                                : 'whatsapp_slots.waitlisted.title_full',
                        )}
                    </DialogTitle>
                    <DialogDescription className="text-body-sm text-secondary">
                        {t('whatsapp_slots.waitlisted.subtitle', {
                            used: status.used,
                            cap: status.cap,
                        })}
                    </DialogDescription>
                </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
                {kpis.map((k) => (
                    <div
                        key={k.label}
                        className="flex min-w-0 flex-col gap-1 rounded-md bg-subtle p-4"
                    >
                        <span className="truncate text-caption text-secondary">
                            {k.label}
                        </span>
                        <span className="truncate text-h3 text-primary tabular">
                            {k.value}
                        </span>
                        <span className="truncate text-caption text-secondary">
                            {k.hint}
                        </span>
                    </div>
                ))}
            </div>

            <ol className="flex flex-col py-1">
                {steps.map((s) => (
                    <li
                        key={s.title}
                        className="flex items-center gap-3 py-2.5"
                    >
                        <s.icon
                            aria-hidden
                            className={cn('size-[18px] shrink-0', s.tone)}
                        />
                        <span className="flex min-w-0 flex-1 flex-col">
                            <span className="text-label text-primary">
                                {s.title}
                            </span>
                            <span className="text-caption text-secondary">
                                {s.hint}
                            </span>
                        </span>
                    </li>
                ))}
            </ol>

            <div className="flex items-start gap-3 rounded-md bg-brand-subtle px-4 py-3">
                <Zap
                    aria-hidden
                    className="mt-0.5 size-[18px] shrink-0 text-brand"
                />
                <p className="text-body-sm text-brand-text">
                    {t(
                        status.priority === 'paid'
                            ? 'whatsapp_slots.waitlisted.meanwhile'
                            : 'whatsapp_slots.waitlisted.meanwhile_upgrade',
                    )}
                </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
                {joined ? (
                    status.priority !== 'paid' ? (
                        <Button asChild>
                            <Link href={billingRoutes.index().url}>
                                {t('whatsapp_slots.waitlisted.upgrade')}
                            </Link>
                        </Button>
                    ) : null
                ) : (
                    <Button onClick={onJoin} loading={busy}>
                        {t('whatsapp_slots.waitlisted.join')}
                    </Button>
                )}
                <Button variant="secondary" asChild>
                    <Link href={notificationSettings().url}>
                        <Bell aria-hidden />
                        {t('whatsapp_slots.waitlisted.notification_settings')}
                    </Link>
                </Button>
                {joined ? (
                    <Button
                        variant="ghost"
                        onClick={onLeave}
                        loading={busy}
                        className="sm:ms-auto"
                    >
                        {t('whatsapp_slots.waitlisted.leave')}
                    </Button>
                ) : null}
            </div>
        </div>
    );
}

/** Loading state for the slot check (skeleton of the waitlisted card). */
export function WhatsappSlotSkeleton() {
    return (
        <div className="flex flex-col gap-4 p-6" aria-busy>
            <div className="flex items-center gap-4">
                <span className="size-12 shrink-0 skeleton-shimmer rounded-full" />
                <div className="flex flex-1 flex-col gap-2">
                    <span className="h-5 w-2/3 skeleton-shimmer rounded-sm" />
                    <span className="h-4 w-full skeleton-shimmer rounded-sm" />
                </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
                {[0, 1, 2].map((i) => (
                    <span
                        key={i}
                        className="h-24 skeleton-shimmer rounded-md"
                    />
                ))}
            </div>
        </div>
    );
}
