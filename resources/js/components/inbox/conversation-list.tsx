import { Link } from '@inertiajs/react';
import {
    Check,
    ChevronDown,
    Filter,
    Inbox as InboxIcon,
    SearchX,
    Sparkles,
} from 'lucide-react';
import * as React from 'react';
import {
    Avatar,
    Button,
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    EmptyState,
    SearchInput,
    SkeletonListItem,
} from '@/components/ui';
import { useT } from '@/i18n';
import { formatNumber, formatRelativeShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import { show } from '@/routes/inbox';
import type {
    Conversation,
    InboxCounts,
    InboxFilters,
    Member,
    Tag,
} from './types';
import { channelKind, SLA_MS, useNow } from './utils';

type Option = { value: string | undefined; label: string };

function FilterChip({
    label,
    active,
    options,
    value,
    onSelect,
}: {
    label: string;
    active: boolean;
    options: Option[];
    value: string | undefined;
    onSelect: (v: string | undefined) => void;
}) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className={cn(
                        'inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-label whitespace-nowrap transition-colors',
                        active
                            ? 'border-brand bg-brand-subtle text-brand-text'
                            : 'border-default bg-surface text-primary hover:bg-hover',
                    )}
                >
                    {label}
                    <ChevronDown className="size-4" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="start"
                className="max-h-72 min-w-44 overflow-y-auto"
            >
                {options.map((o) => (
                    <DropdownMenuItem
                        key={o.value ?? 'any'}
                        onSelect={() => onSelect(o.value)}
                    >
                        <span className="flex-1">{o.label}</span>
                        {o.value === value ? (
                            <Check className="size-4 text-brand" />
                        ) : null}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

export function ConversationRow({
    c,
    selected,
    meId,
    href,
    now,
    compact,
}: {
    c: Conversation;
    selected: boolean;
    meId: string | undefined;
    href: string;
    now: number;
    compact?: boolean;
}) {
    const t = useT();
    const waitedMs = c.waiting_since
        ? now - new Date(c.waiting_since).getTime()
        : 0;
    const humanWaiting =
        c.needs_human && c.waiting_since !== null && !c.assignee;
    const slaWarn = humanWaiting && waitedMs > 5 * 60_000;
    const slaLeft = SLA_MS - waitedMs;
    const unread = c.unread_count > 0;
    const takenByMe = c.ai_mode === 'human' && c.assignee?.id === meId;

    return (
        <Link
            href={href}
            preserveScroll
            preserveState
            className={cn(
                'relative flex gap-3 border-b border-subtle px-4 py-3.5 text-start transition-colors hover:bg-hover',
                selected && 'bg-brand-subtle hover:bg-brand-subtle',
                slaWarn &&
                    'before:absolute before:inset-y-0 before:start-0 before:w-[3px] before:bg-warning',
                compact && 'px-4 py-3',
            )}
            aria-current={selected ? 'true' : undefined}
        >
            <Avatar
                name={c.contact?.name}
                src={c.contact?.avatar_url}
                size="lg"
                channel={channelKind(c.channel_type)}
                className="mt-0.5"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-baseline gap-2">
                    <span
                        className={cn(
                            'min-w-0 flex-1 truncate text-primary',
                            unread ? 'text-title' : 'text-label-lg',
                        )}
                    >
                        {c.contact?.name}
                    </span>
                    {c.last_message_at ? (
                        <span
                            className={cn(
                                'shrink-0 text-caption tabular',
                                slaWarn
                                    ? 'text-danger-text'
                                    : unread
                                      ? 'text-brand-text'
                                      : 'text-tertiary',
                            )}
                        >
                            {formatRelativeShort(
                                c.last_message_at,
                                undefined,
                                new Date(now),
                            )}
                        </span>
                    ) : null}
                </div>
                <div className="flex items-center gap-2">
                    <p
                        className={cn(
                            'min-w-0 flex-1 truncate text-body-sm',
                            unread ? 'text-primary' : 'text-secondary',
                        )}
                    >
                        {c.last_message_direction === 'outbound' &&
                        c.ai_mode === 'ai'
                            ? 'AI: '
                            : ''}
                        {c.last_message_preview ?? t('inbox.list.no_preview')}
                    </p>
                    {unread ? (
                        <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-brand text-label-sm text-on-brand tabular">
                            {formatNumber(c.unread_count)}
                        </span>
                    ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
                    {takenByMe ? (
                        <span className="text-label-sm text-brand-text">
                            {t('inbox.list.you_took')}
                        </span>
                    ) : null}
                    {humanWaiting && !takenByMe ? (
                        <span className="inline-flex h-5 items-center rounded-sm bg-warning-subtle px-1.5 text-label-sm text-warning-text">
                            {slaLeft > 0
                                ? t('inbox.list.sla_left', {
                                      time: formatRelativeShort(
                                          now - slaLeft,
                                          undefined,
                                          new Date(now),
                                      ),
                                  })
                                : t('inbox.list.sla_over', {
                                      time: formatRelativeShort(
                                          now + slaLeft,
                                          undefined,
                                          new Date(now),
                                      ),
                                  })}
                        </span>
                    ) : null}
                    {c.ai_mode === 'ai' &&
                    c.last_message_direction === 'outbound' ? (
                        <span className="inline-flex h-5 items-center gap-1 rounded-sm bg-accent-subtle px-1.5 text-label-sm text-accent-text">
                            <Sparkles className="size-3" />
                            {t('inbox.list.ai')}
                        </span>
                    ) : null}
                    {c.status === 'closed' ? (
                        <span className="inline-flex h-5 items-center rounded-sm bg-success-subtle px-1.5 text-label-sm text-success-text">
                            {t('inbox.list.resolved')}
                        </span>
                    ) : null}
                    {(c.tags ?? []).slice(0, 2).map((tag) => (
                        <span
                            key={tag.id}
                            className="inline-flex h-5 items-center rounded-sm bg-subtle px-1.5 text-label-sm text-secondary"
                        >
                            {tag.name}
                        </span>
                    ))}
                    {c.assignee && !takenByMe ? (
                        <span className="inline-flex items-center gap-1 text-label-sm text-secondary">
                            <Avatar
                                name={c.assignee.name}
                                src={c.assignee.avatar_url}
                                size="xs"
                            />
                            {c.assignee.name}
                        </span>
                    ) : null}
                </div>
            </div>
        </Link>
    );
}

/** Conversation list column (Figma 04 Inbox, 328 px). */
export function ConversationList({
    items,
    filters,
    counts,
    tags,
    members,
    selectedId,
    meId,
    hasMore,
    loadingMore,
    onLoadMore,
    onChange,
    loading,
    hasChannels,
    headerStart,
    mobile,
}: {
    items: Conversation[];
    filters: InboxFilters;
    counts: InboxCounts | undefined;
    tags: Tag[];
    members: Member[];
    selectedId: string | null;
    meId: string | undefined;
    hasMore: boolean;
    loadingMore: boolean;
    onLoadMore: () => void;
    onChange: (next: InboxFilters) => void;
    loading: boolean;
    hasChannels: boolean;
    headerStart?: React.ReactNode;
    mobile?: boolean;
}) {
    const t = useT();
    const now = useNow(30_000);
    const [q, setQ] = React.useState(filters.q ?? '');
    const view = filters.view ?? 'all';
    const set = (patch: Partial<InboxFilters>) =>
        onChange({ ...filters, ...patch });

    React.useEffect(() => setQ(filters.q ?? ''), [filters.q]);
    React.useEffect(() => {
        if ((filters.q ?? '') === q) {
            return;
        }

        const id = window.setTimeout(() => set({ q: q || undefined }), 350);

        return () => window.clearTimeout(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q]);

    const filtered = Boolean(
        filters.q ||
        filters.channel ||
        filters.tag_id ||
        filters.assignee_id ||
        filters.ai_mode ||
        filters.status,
    );
    const count =
        view === 'resolved'
            ? undefined
            : (counts?.[view as keyof InboxCounts] as number | undefined);
    const statusLabel = filters.status
        ? t(`inbox.list.status_${filters.status}`)
        : t('inbox.list.status_open');
    const channelLabel = filters.channel
        ? t(`inbox.channel.${filters.channel}`)
        : t('inbox.list.all_channels');
    const assignee =
        filters.assignee_id === 'none'
            ? t('inbox.list.unassigned')
            : members.find((m) => m.user_id === filters.assignee_id)?.name;
    const tag = tags.find((x) => x.id === filters.tag_id)?.name;

    return (
        <div className="flex h-full min-h-0 flex-col">
            {mobile ? (
                <div className="flex flex-col gap-3 border-b border-default px-4 pt-3 pb-3">
                    <div>
                        <h1 className="text-h3 text-primary">
                            {t('inbox.title')}
                        </h1>
                        <p className="text-body-sm text-secondary">
                            {t('inbox.list.mobile_subtitle', {
                                count: formatNumber(counts?.needs_human ?? 0),
                            })}
                        </p>
                    </div>
                    <SearchInput
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        onClear={() => setQ('')}
                        placeholder={t('inbox.list.search')}
                        size="sm"
                    />
                    <div className="-mx-4 scrollbar-none flex gap-2 overflow-x-auto px-4">
                        {(
                            [
                                ['needs_human', t('inbox.list.mobile_waiting')],
                                ['mine', t('inbox.views.mine')],
                                ['all', t('inbox.list.mobile_all')],
                                ['ai', t('inbox.list.ai')],
                            ] as const
                        ).map(([v, label]) => {
                            const n = counts?.[v as keyof InboxCounts] as
                                | number
                                | undefined;

                            return (
                                <button
                                    key={v}
                                    type="button"
                                    onClick={() => onChange({ view: v })}
                                    className={cn(
                                        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-label',
                                        view === v
                                            ? 'border-brand bg-brand text-on-brand'
                                            : 'border-default bg-surface text-primary',
                                    )}
                                >
                                    {label}
                                    {n ? (
                                        <span className="tabular opacity-80">
                                            {formatNumber(n)}
                                        </span>
                                    ) : null}
                                </button>
                            );
                        })}
                    </div>
                </div>
            ) : (
                <div className="flex flex-col gap-3 border-b border-default px-4 pt-4 pb-3">
                    <div className="flex items-center gap-2">
                        {headerStart}
                        <h2 className="flex-1 text-h4 text-primary">
                            {t(`inbox.views.${view}`)}{' '}
                            {count != null ? (
                                <span className="text-body text-tertiary tabular">
                                    {formatNumber(count)}
                                </span>
                            ) : null}
                        </h2>
                        <Filter className="size-5 text-secondary" aria-hidden />
                    </div>
                    <SearchInput
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        onClear={() => setQ('')}
                        placeholder={t('inbox.list.search')}
                        size="sm"
                    />
                    <div className="-mx-4 scrollbar-none flex gap-2 overflow-x-auto px-4">
                        <FilterChip
                            label={statusLabel}
                            active={Boolean(filters.status)}
                            value={filters.status}
                            options={[
                                {
                                    value: undefined,
                                    label: t('inbox.list.status_open'),
                                },
                                {
                                    value: 'pending',
                                    label: t('inbox.list.status_pending'),
                                },
                                {
                                    value: 'closed',
                                    label: t('inbox.list.status_closed'),
                                },
                            ]}
                            onSelect={(v) => set({ status: v })}
                        />
                        <FilterChip
                            label={channelLabel}
                            active={Boolean(filters.channel)}
                            value={filters.channel}
                            options={[
                                {
                                    value: undefined,
                                    label: t('inbox.list.all_channels'),
                                },
                                ...['messenger', 'instagram', 'whatsapp'].map(
                                    (c) => ({
                                        value: c,
                                        label: t(`inbox.channel.${c}`),
                                    }),
                                ),
                            ]}
                            onSelect={(v) => set({ channel: v })}
                        />
                        <FilterChip
                            label={assignee ?? t('inbox.list.assignee')}
                            active={Boolean(filters.assignee_id)}
                            value={filters.assignee_id}
                            options={[
                                {
                                    value: undefined,
                                    label: t('inbox.list.anyone'),
                                },
                                {
                                    value: 'none',
                                    label: t('inbox.list.unassigned'),
                                },
                                ...members.map((m) => ({
                                    value: m.user_id,
                                    label: m.name,
                                })),
                            ]}
                            onSelect={(v) => set({ assignee_id: v })}
                        />
                        <FilterChip
                            label={tag ?? t('inbox.list.tag')}
                            active={Boolean(filters.tag_id)}
                            value={filters.tag_id}
                            options={[
                                {
                                    value: undefined,
                                    label: t('inbox.list.all_tags'),
                                },
                                ...tags.map((x) => ({
                                    value: x.id,
                                    label: x.name,
                                })),
                            ]}
                            onSelect={(v) => set({ tag_id: v })}
                        />
                        <FilterChip
                            label={
                                filters.ai_mode
                                    ? t(
                                          filters.ai_mode === 'ai'
                                              ? 'inbox.list.ai_only'
                                              : 'inbox.list.human_only',
                                      )
                                    : t('inbox.list.ai_human')
                            }
                            active={Boolean(filters.ai_mode)}
                            value={filters.ai_mode}
                            options={[
                                {
                                    value: undefined,
                                    label: t('inbox.list.anyone'),
                                },
                                { value: 'ai', label: t('inbox.list.ai_only') },
                                {
                                    value: 'human',
                                    label: t('inbox.list.human_only'),
                                },
                            ]}
                            onSelect={(v) => set({ ai_mode: v })}
                        />
                    </div>
                    <div className="flex items-center justify-between text-caption">
                        <span className="text-secondary">
                            {t(
                                filters.sort === 'waiting'
                                    ? 'inbox.list.sort_waiting'
                                    : 'inbox.list.sort_recent',
                            )}
                        </span>
                        <button
                            type="button"
                            className="text-link hover:underline"
                            onClick={() =>
                                set({
                                    sort:
                                        filters.sort === 'waiting'
                                            ? undefined
                                            : 'waiting',
                                })
                            }
                        >
                            {t(
                                filters.sort === 'waiting'
                                    ? 'inbox.list.newest_first'
                                    : 'inbox.list.oldest_first',
                            )}
                        </button>
                    </div>
                </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto" aria-busy={loading}>
                {loading && items.length === 0 ? (
                    Array.from({ length: 7 }, (_, i) => (
                        <SkeletonListItem
                            key={i}
                            className="border-b border-subtle px-4 py-3.5"
                        />
                    ))
                ) : items.length === 0 ? (
                    !hasChannels ? (
                        <EmptyState
                            className="mt-10 px-6"
                            icon={<InboxIcon />}
                            tone="brand"
                            title={t('inbox.list.no_channels_title')}
                            description={t('inbox.list.no_channels_desc')}
                            actions={
                                <Button asChild size="sm">
                                    <a href="/channels">
                                        {t('inbox.list.no_channels_cta')}
                                    </a>
                                </Button>
                            }
                        />
                    ) : filtered ? (
                        <EmptyState
                            className="mt-10 px-6"
                            icon={<SearchX />}
                            title={t('inbox.list.no_results_title')}
                            description={t('inbox.list.no_results_desc')}
                            actions={
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => onChange({ view })}
                                >
                                    {t('inbox.list.reset')}
                                </Button>
                            }
                        />
                    ) : (
                        <EmptyState
                            className="mt-10 px-6"
                            icon={<Check />}
                            tone="success"
                            title={t('inbox.list.empty_title')}
                            description={t('inbox.list.empty_desc')}
                        />
                    )
                ) : (
                    <>
                        {items.map((c) => (
                            <ConversationRow
                                key={c.id}
                                c={c}
                                selected={c.id === selectedId}
                                meId={meId}
                                now={now}
                                href={show.url(c.id, {
                                    query: filters as Record<string, string>,
                                })}
                            />
                        ))}
                        {hasMore ? (
                            <div className="p-3">
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    block
                                    loading={loadingMore}
                                    onClick={onLoadMore}
                                >
                                    {t('inbox.list.load_more')}
                                </Button>
                            </div>
                        ) : null}
                    </>
                )}
            </div>
        </div>
    );
}
