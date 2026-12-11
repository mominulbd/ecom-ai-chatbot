import { CircleCheck, CircleX, Clock3, TriangleAlert } from 'lucide-react';
import type { BadgeTone } from '@/components/ui/badge';
import { Badge } from '@/components/ui/badge';
import type { ChannelKind } from '@/components/ui/channel-icon';
import { useT } from '@/i18n';
import { formatRelativeShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Channel, HealthCheck, HealthState } from './types';

export const STATE_TONE: Record<HealthState, BadgeTone> = {
    healthy: 'success',
    warning: 'warning',
    broken: 'danger',
    disconnected: 'neutral',
};

export function channelKind(c: Pick<Channel, 'type'>): ChannelKind {
    return c.type === 'fb_comments' ? 'facebook' : c.type;
}

/** "Facebook Page · Messenger", "Cloud API · Coexistence" ... */
export function useChannelSubtitle() {
    const t = useT();
    return (c: Channel): string => {
        if (c.type === 'whatsapp')
            return t(
                c.settings.coexistence
                    ? 'channels.types.whatsapp_coexistence'
                    : 'channels.types.whatsapp',
            );
        if (c.type === 'instagram')
            return t(
                c.settings.comments_enabled === false
                    ? 'channels.types.instagram_dm'
                    : 'channels.types.instagram',
            );
        return t(`channels.types.${c.type}`);
    };
}

/** Display title: WhatsApp number, @username for Instagram, else the name. */
export function channelTitle(c: Channel): string {
    if (c.type === 'whatsapp')
        return (
            (c.settings.display_phone_number as string | undefined) ??
            c.username ??
            c.name
        );
    if (c.type === 'instagram' && c.username) return `@${c.username}`;
    return c.name;
}

export function StateBadge({ state }: { state: HealthState }) {
    const t = useT();
    return (
        <Badge tone={STATE_TONE[state]} size="sm" dot>
            {t(`channels.state.${state}`)}
        </Badge>
    );
}

function chipLabel(t: ReturnType<typeof useT>, c: HealthCheck): string {
    switch (c.key) {
        case 'token':
            return t(
                c.status === 'fail'
                    ? 'channels.checks.token_fail'
                    : 'channels.checks.token',
            );
        case 'webhook':
            return t(
                c.status === 'fail'
                    ? 'channels.checks.webhook_fail'
                    : 'channels.checks.webhook',
            );
        case 'payment_method':
            return t(
                c.status === 'ok'
                    ? 'channels.checks.payment_method'
                    : 'channels.checks.payment_method_warn',
            );
        case 'quality':
            return t('channels.checks.quality', {
                value: t(
                    `channels.checks.quality_values.${c.value ?? 'UNKNOWN'}`,
                ),
            });
        default:
            return t(`channels.checks.${c.key}`);
    }
}

const CHIP: Record<string, string> = {
    ok: 'border-default text-secondary [&_svg]:text-success',
    warn: 'border-warning-subtle bg-warning-subtle text-warning-text',
    fail: 'border-danger-subtle bg-danger-subtle text-danger-text',
};

export function HealthChip({
    status,
    children,
    icon,
}: {
    status: string;
    children: React.ReactNode;
    icon?: React.ReactNode;
}) {
    const Icon =
        status === 'ok'
            ? CircleCheck
            : status === 'warn'
              ? TriangleAlert
              : CircleX;
    return (
        <span
            className={cn(
                'inline-flex h-6 items-center gap-1 rounded-full border px-2 text-label-sm whitespace-nowrap [&_svg]:size-3.5',
                CHIP[status] ?? CHIP.ok,
            )}
        >
            {icon ?? <Icon aria-hidden />}
            {children}
        </span>
    );
}

/** Health chips of a row: checks + "last message N min" (warn after 2 h without events on a broken channel). */
export function HealthChips({ channel }: { channel: Channel }) {
    const t = useT();
    const checks = channel.health.checks;
    const last = channel.last_event_at;
    const stale = channel.health.state === 'broken';
    return (
        <div className="flex flex-wrap gap-1.5">
            {checks.map((c) => (
                <HealthChip key={c.key} status={c.status}>
                    {chipLabel(t, c)}
                </HealthChip>
            ))}
            {last ? (
                <HealthChip
                    status={stale ? 'warn' : 'ok'}
                    icon={
                        stale ? undefined : (
                            <Clock3 aria-hidden className="hidden" />
                        )
                    }
                >
                    {t(
                        channel.type === 'fb_comments'
                            ? 'channels.checks.last_comment'
                            : 'channels.checks.last_message',
                        {
                            time: formatRelativeShort(last),
                        },
                    )}
                </HealthChip>
            ) : null}
        </div>
    );
}

/** Today's activity: 8 three-hour buckets. Empty buckets render as a dash. */
export function Sparkline({
    values,
    tone = 'brand',
}: {
    values: number[];
    tone?: 'brand' | 'danger';
}) {
    const max = Math.max(1, ...values);
    return (
        <span className="flex h-6 items-end gap-0.5" aria-hidden>
            {values.map((v, i) => (
                <span
                    key={i}
                    className={cn(
                        'w-1 rounded-full',
                        v === 0 ? 'h-0.5' : '',
                        tone === 'danger' ? 'bg-danger' : 'bg-brand',
                        v === 0 && 'opacity-60',
                    )}
                    style={
                        v === 0
                            ? undefined
                            : {
                                  height: `${Math.max(25, Math.round((v / max) * 100))}%`,
                              }
                    }
                />
            ))}
        </span>
    );
}
