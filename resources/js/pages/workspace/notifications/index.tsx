import { Head, router } from '@inertiajs/react';
import { BellOff, CheckCheck } from 'lucide-react';
import * as React from 'react';
import { NotificationItem } from '@/components/workspace/notifications/notification-item';
import type { AppNotification } from '@/components/workspace/notifications/types';
import type { CursorPage } from '@/components/workspace/lib/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { LoadMore } from '@/components/ui/pagination';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { t as translate, useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import workspaceRoutes from '@/routes/workspace';

type Filter =
    | 'all'
    | 'unread'
    | 'handoff'
    | 'order'
    | 'channel_reauth'
    | 'invite_accepted';

type Props = {
    filter: Filter;
    notifications: CursorPage<AppNotification>;
    unread: number;
};

const FILTERS: Filter[] = [
    'all',
    'unread',
    'handoff',
    'order',
    'channel_reauth',
    'invite_accepted',
];
const routes = workspaceRoutes.notifications;

/** Day bucket in the workspace time zone: today / yesterday / earlier. */
function bucket(iso: string | null): 'today' | 'yesterday' | 'earlier' {
    if (!iso) {
        return 'earlier';
    }

    const day = (d: Date) =>
        d.toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
    const now = new Date();
    const yesterday = new Date(now.getTime() - 86_400_000);
    const value = day(new Date(iso));

    return value === day(now)
        ? 'today'
        : value === day(yesterday)
          ? 'yesterday'
          : 'earlier';
}

/**
 * Notification centre page (Figma 17 Flow A as a full page; mobile 18 · 33:77696): filter tabs, items grouped
 * by day, mark one / all as read, cursor "load more".
 */
export default function NotificationsIndex({
    filter,
    notifications,
    unread,
}: Props) {
    const t = useT();
    const [items, setItems] = React.useState(notifications.data);
    const [next, setNext] = React.useState(notifications.links.next);
    const [loadingMore, setLoadingMore] = React.useState(false);

    React.useEffect(() => {
        setItems(notifications.data);
        setNext(notifications.links.next);
    }, [notifications]);

    const groups = React.useMemo(() => {
        const out: Record<string, AppNotification[]> = {};

        for (const n of items) {
            (out[bucket(n.created_at)] ??= []).push(n);
        }

        return (['today', 'yesterday', 'earlier'] as const)
            .filter((g) => out[g]?.length)
            .map((g) => ({ key: g, items: out[g] }));
    }, [items]);

    const open = (n: AppNotification) => {
        if (!n.read) {
            router.post(
                routes.read.url(n.id),
                {},
                {
                    preserveScroll: true,
                    preserveState: true,
                    only: ['counters', 'unread'],
                },
            );
        }
    };

    const loadMore = () => {
        if (!next) {
            return;
        }

        setLoadingMore(true);
        router.get(
            next,
            {},
            {
                only: ['notifications'],
                preserveScroll: true,
                preserveState: true,
                preserveUrl: true,
                onSuccess: (page) => {
                    const more = (page.props as unknown as Props).notifications;
                    setItems((current) => [
                        ...current,
                        ...more.data.filter(
                            (n) => !current.some((c) => c.id === n.id),
                        ),
                    ]);
                    setNext(more.links.next);
                },
                onFinish: () => setLoadingMore(false),
            },
        );
    };

    return (
        <>
            <Head title={t('workspace.notifications.title')} />
            <PageHeader
                title={t('workspace.notifications.title')}
                description={t('workspace.notifications.description')}
                meta={
                    unread > 0 ? (
                        <span className="text-label text-brand-text">
                            {t('workspace.notifications.unread_count', {
                                count: unread,
                            })}
                        </span>
                    ) : null
                }
                actions={
                    <Button
                        variant="secondary"
                        leadingIcon={<CheckCheck />}
                        disabled={unread === 0}
                        onClick={() =>
                            router.post(
                                routes.readAll.url(),
                                {},
                                { preserveScroll: true },
                            )
                        }
                    >
                        {t('workspace.notifications.mark_all_read')}
                    </Button>
                }
            />
            <Tabs
                value={filter}
                onValueChange={(value) =>
                    router.get(
                        routes.index.url({
                            query: value === 'all' ? {} : { filter: value },
                        }),
                        {},
                        { preserveScroll: true },
                    )
                }
            >
                <TabsList className="scrollbar-none overflow-x-auto">
                    {FILTERS.map((f) => (
                        <TabsTrigger
                            key={f}
                            value={f}
                            count={
                                f === 'unread' && unread > 0
                                    ? formatNumber(unread)
                                    : undefined
                            }
                        >
                            {t(`workspace.notifications.filters.${f}`)}
                        </TabsTrigger>
                    ))}
                </TabsList>
            </Tabs>
            <Card className="overflow-hidden p-0">
                {items.length === 0 ? (
                    <EmptyState
                        className="py-16"
                        icon={
                            filter === 'unread' ? <CheckCheck /> : <BellOff />
                        }
                        title={
                            filter === 'unread'
                                ? t(
                                      'workspace.notifications.empty.unread_title',
                                  )
                                : t('workspace.notifications.empty.title')
                        }
                        description={t(
                            'workspace.notifications.empty.description',
                        )}
                    />
                ) : (
                    groups.map((group) => (
                        <section
                            key={group.key}
                            aria-labelledby={`n-${group.key}`}
                        >
                            <h2
                                id={`n-${group.key}`}
                                className="border-b border-default bg-surface px-4 pt-4 pb-2 text-overline text-tertiary text-overline-case"
                            >
                                {t(
                                    `workspace.notifications.groups.${group.key}`,
                                )}
                            </h2>
                            <ul className="divide-y divide-[var(--border-subtle)] border-b border-default last:border-b-0">
                                {group.items.map((n) => (
                                    <NotificationItem
                                        key={n.id}
                                        notification={n}
                                        onOpen={open}
                                    />
                                ))}
                            </ul>
                        </section>
                    ))
                )}
            </Card>
            <LoadMore
                hasMore={Boolean(next)}
                loading={loadingMore}
                onLoadMore={loadMore}
            >
                {t('workspace.notifications.load_more')}
            </LoadMore>
        </>
    );
}

NotificationsIndex.layout = () => ({
    breadcrumbs: [
        {
            title: translate('workspace.notifications.title'),
            href: routes.index.url(),
        },
    ],
});
