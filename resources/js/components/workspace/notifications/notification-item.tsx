import { Link } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';
import {
    Bell,
    MessageSquare,
    ShoppingBag,
    TriangleAlert,
    UserPlus,
    UserRound,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n';
import { formatRelativeShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AppNotification } from './types';

const KIND: Record<
    string,
    { icon: LucideIcon; tone: string; action?: string }
> = {
    handoff: {
        icon: UserRound,
        tone: 'bg-warning-subtle text-warning-text',
        action: 'open_chat',
    },
    order: { icon: ShoppingBag, tone: 'bg-success-subtle text-success-text' },
    channel_reauth: {
        icon: TriangleAlert,
        tone: 'bg-danger-subtle text-danger-text',
        action: 'reconnect',
    },
    // WhatsApp onboarding slot reserved / waitlist update (Admin → WhatsApp slots).
    whatsapp_slot: {
        icon: MessageSquare,
        tone: 'bg-success-subtle text-success-text',
        action: 'connect',
    },
    invite_accepted: {
        icon: UserPlus,
        tone: 'bg-brand-subtle text-brand-text',
    },
};

/**
 * Notification Item — Figma Local/Notification Item (33:5715) as used in the dropdown 34:115370:
 * 40px tinted icon circle, Label/Large title + Body/Small text, relative time and an unread dot on the right,
 * optional inline action (open chat / reconnect). Unread rows sit on bg/subtle.
 */
export function NotificationItem({
    notification,
    onOpen,
    compact,
}: {
    notification: AppNotification;
    /** Called before navigating (marks the item read). */
    onOpen: (n: AppNotification) => void;
    compact?: boolean;
}) {
    const t = useT();
    const kind = KIND[notification.kind] ?? {
        icon: Bell,
        tone: 'bg-subtle text-secondary',
    };
    const Icon = kind.icon;
    const href = notification.url ?? '#';

    return (
        <li
            className={cn(
                'relative flex gap-3 px-4 py-3 transition-colors hover:bg-hover',
                !notification.read && 'bg-subtle',
            )}
        >
            <span
                className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-full [&_svg]:size-5',
                    kind.tone,
                )}
                aria-hidden
            >
                <Icon />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-start gap-3">
                    <Link
                        href={href}
                        onClick={() => onOpen(notification)}
                        className="min-w-0 flex-1 rounded-xs text-label-lg text-primary outline-none after:absolute after:inset-0 focus-visible:shadow-focus"
                    >
                        {notification.title}
                    </Link>
                    <span className="flex shrink-0 items-center gap-2">
                        {notification.created_at ? (
                            <time
                                dateTime={notification.created_at}
                                className="text-caption text-tertiary"
                            >
                                {formatRelativeShort(notification.created_at)}
                            </time>
                        ) : null}
                        {!notification.read ? (
                            <span
                                className="size-2 rounded-full bg-brand"
                                aria-label={t(
                                    'workspace.notifications.filters.unread',
                                )}
                            />
                        ) : null}
                    </span>
                </div>
                <p
                    className={cn(
                        'text-body-sm text-secondary',
                        compact && 'line-clamp-2',
                    )}
                >
                    {notification.body}
                </p>
                {kind.action && notification.url ? (
                    <div className="relative z-10 pt-1">
                        <Button asChild variant="secondary" size="xs">
                            <Link
                                href={notification.url}
                                onClick={() => onOpen(notification)}
                            >
                                {t(
                                    `workspace.notifications.actions.${kind.action}`,
                                )}
                            </Link>
                        </Button>
                    </div>
                ) : null}
            </div>
        </li>
    );
}
