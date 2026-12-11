import { Link, router, usePage } from '@inertiajs/react';
import { BellOff, CheckCheck, Settings2 } from 'lucide-react';
import * as React from 'react';
import { NotificationsButton } from '@/components/shell/notifications-button';
import { Badge, CountBadge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { IconButton } from '@/components/ui/icon-button';
import { SkeletonListItem } from '@/components/ui/skeleton';
import { useT } from '@/i18n';
import { echoIsConfigured, useEchoNotification } from '@/lib/echo';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import workspaceRoutes from '@/routes/workspace';
import { jsonFetch } from '../lib/json-fetch';
import { NotificationItem } from './notification-item';
import type { AppNotification } from './types';

type Feed = { data: AppNotification[]; unread: number };

const notificationRoutes = workspaceRoutes.notifications;

/** Settings › Notifications (workspace settings). */
const NOTIFICATION_SETTINGS_URL =
    workspaceRoutes.settings.notifications.edit.url();

/**
 * Top-bar bell + dropdown (Figma 17 Flow A, 34:115370 / empty 34:116235 / loading 34:116306).
 * Fetches the latest 10 when opened; live updates from `notification.created` on `private-user.{id}`
 * refresh the `counters` shared prop.
 */
export function NotificationsBell() {
    const t = useT();
    const user = usePage().props.auth.user;
    const [markAllSignal, setMarkAllSignal] = React.useState(0);

    return (
        <>
            {user && echoIsConfigured() ? (
                <LiveCounter userId={user.id} />
            ) : null}
            <NotificationsButton
                onMarkAllRead={() => setMarkAllSignal((n) => n + 1)}
            >
                <NotificationsFeed markAllSignal={markAllSignal} />
                <div className="border-t border-default px-4 py-3 text-center">
                    <Link
                        href={notificationRoutes.index.url()}
                        className="rounded-xs text-label text-link outline-none hover:underline focus-visible:shadow-focus"
                    >
                        {t('workspace.notifications.view_all')}
                    </Link>
                </div>
            </NotificationsButton>
        </>
    );
}

function LiveCounter({ userId }: { userId: string }) {
    useEchoNotification(`user.${userId}`, () => {
        router.reload({ only: ['counters'] });
    });

    return null;
}

function NotificationsFeed({ markAllSignal }: { markAllSignal: number }) {
    const t = useT();
    const [tab, setTab] = React.useState<'all' | 'unread'>('all');
    const [feed, setFeed] = React.useState<Feed | null>(null);
    const [error, setError] = React.useState(false);

    const load = React.useCallback(() => {
        setError(false);
        jsonFetch<Feed>(
            notificationRoutes.recent.url({
                query: tab === 'unread' ? { filter: 'unread' } : {},
            }),
        )
            .then(setFeed)
            .catch(() => setError(true));
    }, [tab]);

    React.useEffect(load, [load]);

    React.useEffect(() => {
        if (markAllSignal === 0) {
            return;
        }

        jsonFetch(notificationRoutes.readAll.url(), { method: 'POST' })
            .then(() => {
                setFeed((f) =>
                    f
                        ? {
                              unread: 0,
                              data: f.data.map((n) => ({ ...n, read: true })),
                          }
                        : f,
                );
                router.reload({ only: ['counters'] });
            })
            .catch(() => setError(true));
    }, [markAllSignal]);

    const open = (n: AppNotification) => {
        if (!n.read) {
            void jsonFetch(notificationRoutes.read.url(n.id), {
                method: 'POST',
            }).catch(() => undefined);
        }
    };

    return (
        <div>
            <div
                role="tablist"
                className="flex items-center gap-4 border-b border-default px-4"
            >
                {(['all', 'unread'] as const).map((key) => (
                    <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={tab === key}
                        onClick={() => setTab(key)}
                        className={cn(
                            'relative flex h-10 items-center gap-1.5 text-label-lg outline-none focus-visible:shadow-focus',
                            'after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-t-full',
                            tab === key
                                ? 'text-primary after:bg-brand'
                                : 'text-secondary hover:text-primary',
                        )}
                    >
                        {t(`workspace.notifications.filters.${key}`)}
                        {key === 'unread' && feed && feed.unread > 0 ? (
                            <CountBadge tone={tab === key ? 'brand' : 'muted'}>
                                {formatNumber(feed.unread)}
                            </CountBadge>
                        ) : null}
                    </button>
                ))}
                <span className="flex-1" />
                {feed && feed.unread > 0 ? (
                    <Badge tone="brand" size="sm">
                        {t('workspace.notifications.new_badge', {
                            count: feed.unread,
                        })}
                    </Badge>
                ) : null}
                <IconButton
                    size="sm"
                    variant="ghost"
                    label={t('workspace.notifications.settings')}
                    icon={<Settings2 />}
                    onClick={() => router.visit(NOTIFICATION_SETTINGS_URL)}
                />
            </div>
            {error ? (
                <ErrorState
                    size="sm"
                    title={t('workspace.notifications.error.title')}
                    description={t('workspace.notifications.error.description')}
                    retryLabel={t('workspace.notifications.error.retry')}
                    onRetry={load}
                />
            ) : feed === null ? (
                <div className="flex flex-col gap-1 p-2" aria-busy>
                    <SkeletonListItem />
                    <SkeletonListItem />
                    <SkeletonListItem />
                </div>
            ) : feed.data.length === 0 ? (
                <EmptyState
                    size="sm"
                    icon={tab === 'unread' ? <CheckCheck /> : <BellOff />}
                    title={
                        tab === 'unread'
                            ? t('workspace.notifications.empty.unread_title')
                            : t('workspace.notifications.empty.title')
                    }
                    description={t('workspace.notifications.empty.description')}
                />
            ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                    {feed.data.map((n) => (
                        <NotificationItem
                            key={n.id}
                            notification={n}
                            onOpen={open}
                            compact
                        />
                    ))}
                </ul>
            )}
        </div>
    );
}
