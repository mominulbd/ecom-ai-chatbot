import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    EyeOff,
    Eye,
    Image as ImageIcon,
    Inbox as InboxIcon,
    MessageCircle,
    MessageSquareReply,
    RotateCw,
    Send,
    Sparkles,
    Tag as TagIcon,
    X,
} from 'lucide-react';
import * as React from 'react';
import type { Comment, CommentPost, Paginated } from '@/components/inbox/types';
import { useInboxChannel } from '@/components/inbox/use-inbox-realtime';
import { jsonFetch, useMediaQuery, useNow } from '@/components/inbox/utils';
import {
    Avatar,
    Badge,
    Button,
    ChannelLogo,
    EmptyState,
    IconButton,
    SearchInput,
    Sheet,
    SheetContent,
    SheetTitle,
    Textarea,
    toast,
} from '@/components/ui';
import { t as translate, useT } from '@/i18n';
import { formatNumber, formatRelativeShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import { show as showConversation } from '@/routes/inbox';
import { hide, index, reply, suggest } from '@/routes/inbox/comments';

type Filters = {
    status?: string;
    channel?: string;
    post?: string;
    q?: string;
    post_q?: string;
    comment?: string;
};
type Stats = Record<
    | 'all_count'
    | 'today'
    | 'unreplied'
    | 'ai_replied'
    | 'replied'
    | 'hidden'
    | 'failed'
    | 'dm_sent'
    | 'facebook'
    | 'instagram',
    number
>;

type Props = {
    filters: Filters;
    comments: Paginated<Comment>;
    posts: CommentPost[];
    stats: Stats;
    selected: Comment | null;
};

const STATUS_TABS = [
    ['all', 'tab_all', 'all_count'],
    ['unreplied', 'tab_unreplied', 'unreplied'],
    ['ai_replied', 'tab_ai', 'ai_replied'],
    ['replied', 'tab_replied', 'replied'],
    ['hidden', 'tab_hidden', 'hidden'],
    ['failed', 'tab_failed', 'failed'],
] as const;

function clean(f: Filters): Record<string, string> {
    return Object.fromEntries(Object.entries(f).filter(([, v]) => v)) as Record<
        string,
        string
    >;
}

const opts = { preserveScroll: true, preserveState: true } as const;
const kind = (type: string) =>
    (type === 'instagram' ? 'instagram' : 'facebook') as
        | 'instagram'
        | 'facebook';

function StatusBadge({ c }: { c: Comment }) {
    const t = useT();

    if (c.error) {
        return (
            <Badge tone="danger" size="sm" dot>
                {t('inbox.comments.status_failed')}
            </Badge>
        );
    }

    if (c.is_hidden) {
        return (
            <Badge tone="neutral" size="sm" dot>
                {t('inbox.comments.status_hidden')}
            </Badge>
        );
    }

    if (c.public_reply || c.private_reply) {
        const ai = c.public_reply?.by === 'ai' || c.private_reply?.by === 'ai';

        return (
            <Badge tone={ai ? 'success' : 'info'} size="sm" dot>
                {t(
                    ai
                        ? 'inbox.comments.status_ai'
                        : 'inbox.comments.status_agent',
                )}
            </Badge>
        );
    }

    return (
        <Badge tone="warning" size="sm" dot>
            {t('inbox.comments.status_unreplied')}
        </Badge>
    );
}

function PostThumb({ url, type }: { url: string | null; type: string }) {
    return (
        <span className="relative flex size-14 shrink-0 items-center justify-center rounded-md bg-subtle text-tertiary">
            {url ? (
                <img
                    src={url}
                    alt=""
                    className="size-full rounded-md object-cover"
                />
            ) : (
                <ImageIcon className="size-5" />
            )}
            <span className="absolute -end-1 -bottom-1 rounded-full bg-surface p-0.5">
                <ChannelLogo channel={kind(type)} size={14} />
            </span>
        </span>
    );
}

function PostRail({
    posts,
    filters,
    onChange,
}: {
    posts: CommentPost[];
    filters: Filters;
    onChange: (f: Filters) => void;
}) {
    const t = useT();
    const [q, setQ] = React.useState(filters.post_q ?? '');

    React.useEffect(() => {
        if ((filters.post_q ?? '') === q) {
            return;
        }

        const id = window.setTimeout(
            () => onChange({ ...filters, post_q: q || undefined }),
            350,
        );

        return () => window.clearTimeout(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q]);

    return (
        <aside className="flex min-h-0 w-[296px] shrink-0 flex-col border-e border-default bg-surface">
            <div className="flex flex-col gap-2 border-b border-default p-4">
                <SearchInput
                    size="sm"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onClear={() => setQ('')}
                    placeholder={t('inbox.comments.search_posts')}
                />
                <span className="text-caption text-secondary">
                    {t('inbox.comments.sort_unreplied')}
                </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
                <button
                    type="button"
                    onClick={() => onChange({ ...filters, post: undefined })}
                    className={cn(
                        'flex w-full items-center gap-3 border-b border-subtle px-4 py-3 text-start text-label hover:bg-hover',
                        !filters.post && 'bg-brand-subtle text-brand-text',
                    )}
                >
                    <MessageCircle className="size-4" />
                    {t('inbox.comments.posts_all', {
                        count: formatNumber(posts.length),
                    })}
                </button>
                {posts.map((p) => {
                    const active = filters.post === p.external_id;
                    const replied = p.total_comments - p.unreplied_comments;

                    return (
                        <button
                            key={`${p.channel_id}-${p.external_id}`}
                            type="button"
                            onClick={() =>
                                onChange({
                                    ...filters,
                                    post: p.external_id,
                                    comment: undefined,
                                })
                            }
                            className={cn(
                                'relative flex w-full gap-3 border-b border-subtle px-4 py-3 text-start hover:bg-hover',
                                active &&
                                    'bg-brand-subtle before:absolute before:inset-y-0 before:start-0 before:w-[3px] before:bg-brand',
                            )}
                        >
                            <PostThumb
                                url={p.thumbnail_url}
                                type={p.channel_type}
                            />
                            <div className="flex min-w-0 flex-1 flex-col gap-1">
                                <span className="truncate text-label text-primary">
                                    {p.preview ?? p.external_id}
                                </span>
                                <span className="truncate text-caption text-secondary">
                                    {p.channel_name}
                                    {p.last_comment_at
                                        ? ` · ${formatRelativeShort(p.last_comment_at)}`
                                        : ''}
                                </span>
                                <span className="text-caption">
                                    <span className="text-primary">
                                        {t('inbox.comments.comments_count', {
                                            count: formatNumber(
                                                p.total_comments,
                                            ),
                                        })}
                                    </span>{' '}
                                    {p.unreplied_comments > 0 ? (
                                        <span className="text-danger-text">
                                            {t(
                                                'inbox.comments.unreplied_count',
                                                {
                                                    count: formatNumber(
                                                        p.unreplied_comments,
                                                    ),
                                                },
                                            )}
                                        </span>
                                    ) : (
                                        <span className="text-success-text">
                                            {t('inbox.comments.all_replied')}
                                        </span>
                                    )}
                                </span>
                                <span className="flex h-1 overflow-hidden rounded-full bg-subtle">
                                    <span
                                        className="bg-success"
                                        style={{
                                            width: `${(replied / Math.max(1, p.total_comments)) * 100}%`,
                                        }}
                                    />
                                    <span
                                        className="bg-warning"
                                        style={{
                                            width: `${(p.unreplied_comments / Math.max(1, p.total_comments)) * 100}%`,
                                        }}
                                    />
                                </span>
                            </div>
                        </button>
                    );
                })}
            </div>
        </aside>
    );
}

function CommentCard({
    c,
    active,
    onSelect,
}: {
    c: Comment;
    active: boolean;
    onSelect: () => void;
}) {
    const t = useT();
    const now = useNow(60_000);

    return (
        <article
            className={cn(
                'rounded-lg border bg-surface p-4 transition-colors',
                active
                    ? 'border-brand ring-1 ring-brand'
                    : 'border-default hover:border-strong',
                c.is_hidden && 'opacity-70',
            )}
            onClick={onSelect}
        >
            <div className="flex gap-3">
                <Avatar
                    name={c.author.name}
                    size="md"
                    channel={kind(c.channel_type)}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-label text-primary">
                            {c.author.name}
                        </span>
                        <span className="text-caption text-tertiary">
                            {t('inbox.comments.ago', {
                                time: formatRelativeShort(
                                    c.commented_at,
                                    undefined,
                                    new Date(now),
                                ),
                            })}
                        </span>
                        <span className="ms-auto">
                            <StatusBadge c={c} />
                        </span>
                    </div>
                    <p className="text-body whitespace-pre-wrap text-primary">
                        {c.text}
                    </p>
                    {c.intent ? (
                        <div className="flex items-center gap-1.5">
                            <TagIcon className="size-3.5 text-tertiary" />
                            <Badge tone="brand" size="sm">
                                {t(`inbox.comments.intent.${c.intent}`)}
                            </Badge>
                        </div>
                    ) : null}
                    {c.public_reply || c.private_reply ? (
                        <div className="mt-1 flex flex-col gap-1 rounded-md bg-subtle px-3 py-2.5">
                            <div className="flex items-center gap-2 text-caption text-secondary">
                                <span className="text-label-sm text-primary">
                                    {c.channel_name ?? ''}
                                </span>
                                {(c.public_reply?.by ?? c.private_reply?.by) ===
                                'ai' ? (
                                    <span className="text-accent-text">
                                        {t('inbox.comments.ai_reply_label')}
                                    </span>
                                ) : null}
                            </div>
                            {c.public_reply ? (
                                <p className="text-body-sm text-primary">
                                    {c.public_reply.text}
                                </p>
                            ) : null}
                            <div className="flex flex-wrap gap-2 text-label-sm">
                                {c.public_reply ? (
                                    <span className="text-success-text">
                                        {t('inbox.comments.public_reply_sent')}
                                    </span>
                                ) : null}
                                {c.private_reply ? (
                                    <span className="text-success-text">
                                        {t('inbox.comments.private_reply_sent')}
                                    </span>
                                ) : null}
                            </div>
                        </div>
                    ) : null}
                    {c.error ? (
                        <p className="text-caption text-danger-text">
                            {c.error}
                        </p>
                    ) : null}
                    <div
                        className="mt-1 flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <Button
                            size="xs"
                            variant="ghost"
                            leadingIcon={<MessageSquareReply />}
                            onClick={onSelect}
                        >
                            {t('inbox.comments.reply')}
                        </Button>
                        {c.private_reply?.conversation_id ? (
                            <Button size="xs" variant="ghost" asChild>
                                <Link
                                    href={showConversation.url(
                                        c.private_reply.conversation_id,
                                    )}
                                >
                                    <InboxIcon />
                                    {t('inbox.comments.view_inbox')}
                                </Link>
                            </Button>
                        ) : c.private_reply_allowed ? (
                            <Button
                                size="xs"
                                variant="ghost"
                                leadingIcon={<Send />}
                                onClick={onSelect}
                            >
                                {t('inbox.comments.private_reply')}
                            </Button>
                        ) : null}
                        <IconButton
                            size="xs"
                            label={t(
                                c.is_hidden
                                    ? 'inbox.comments.unhide'
                                    : 'inbox.comments.hide',
                            )}
                            icon={c.is_hidden ? <Eye /> : <EyeOff />}
                            onClick={() =>
                                router.post(
                                    hide.url(c.id),
                                    { hidden: !c.is_hidden },
                                    opts,
                                )
                            }
                        />
                    </div>
                </div>
            </div>
        </article>
    );
}

function DetailPanel({ c, onClose }: { c: Comment; onClose: () => void }) {
    const t = useT();
    const [pub, setPub] = React.useState('');
    const [dm, setDm] = React.useState('');
    const [drafting, setDrafting] = React.useState(false);
    const [busy, setBusy] = React.useState<'public' | 'dm' | null>(null);
    const now = useNow(60_000);
    const daysLeft = c.private_reply_expires_at
        ? Math.max(
              0,
              Math.ceil(
                  (new Date(c.private_reply_expires_at).getTime() - now) /
                      86400_000,
              ),
          )
        : 0;

    React.useEffect(() => {
        setPub('');
        setDm('');
    }, [c.id]);

    const draft = async (target: 'public' | 'dm') => {
        setDrafting(true);

        try {
            const res = await jsonFetch<{ text: string }>(
                suggest.url(c.id),
                'POST',
            );

            if (target === 'public') {
                setPub(res.text);
            } else {
                setDm(res.text);
            }
        } catch (e) {
            toast.error(
                (e as Error).message || t('inbox.errors.ai_unavailable'),
            );
        } finally {
            setDrafting(false);
        }
    };

    const send = (privateReply: boolean) => {
        const text = (privateReply ? dm : pub).trim();

        if (!text) {
            return;
        }

        setBusy(privateReply ? 'dm' : 'public');
        router.post(
            reply.url(c.id),
            { text, private: privateReply },
            {
                ...opts,
                onSuccess: () => (privateReply ? setDm('') : setPub('')),
                onFinish: () => setBusy(null),
            },
        );
    };

    return (
        <div className="flex h-full min-h-0 flex-col bg-surface">
            <div className="flex h-14 shrink-0 items-center gap-2 border-b border-default px-5">
                <h2 className="flex-1 text-title text-primary">
                    {t('inbox.comments.detail')}
                </h2>
                <IconButton
                    size="sm"
                    label={t(
                        c.is_hidden
                            ? 'inbox.comments.unhide'
                            : 'inbox.comments.hide',
                    )}
                    icon={c.is_hidden ? <Eye /> : <EyeOff />}
                    onClick={() =>
                        router.post(
                            hide.url(c.id),
                            { hidden: !c.is_hidden },
                            opts,
                        )
                    }
                />
                <IconButton
                    size="sm"
                    label={t('inbox.panel.cancel')}
                    icon={<X />}
                    onClick={onClose}
                />
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5">
                <div className="flex items-start gap-3">
                    <Avatar
                        name={c.author.name}
                        size="lg"
                        channel={kind(c.channel_type)}
                    />
                    <div className="min-w-0 flex-1">
                        <div className="text-label text-primary">
                            {c.author.name}
                        </div>
                        <div className="text-caption text-secondary">
                            {formatRelativeShort(c.commented_at)} ·{' '}
                            {c.channel_name}
                        </div>
                    </div>
                    {c.private_reply?.conversation_id ? (
                        <Button size="xs" variant="secondary" asChild>
                            <Link
                                href={showConversation.url(
                                    c.private_reply.conversation_id,
                                )}
                            >
                                <InboxIcon />
                                {t('inbox.comments.inbox')}
                            </Link>
                        </Button>
                    ) : null}
                </div>
                <div className="rounded-md bg-subtle p-3">
                    <p className="text-body text-primary">{c.text}</p>
                    {c.intent ? (
                        <Badge tone="brand" size="sm" className="mt-2">
                            {t(`inbox.comments.intent.${c.intent}`)}
                        </Badge>
                    ) : null}
                </div>
                {c.is_hidden ? (
                    <p className="rounded-md bg-warning-subtle px-3 py-2 text-caption text-warning-text">
                        {t('inbox.comments.hidden_note')}
                    </p>
                ) : null}

                <section className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                        <h3 className="text-label text-primary">
                            {t('inbox.comments.public_reply')}
                        </h3>
                        {pub && !c.public_reply ? (
                            <Badge tone="ai" size="sm" dot>
                                {t('inbox.comments.ai_draft')}
                            </Badge>
                        ) : null}
                    </div>
                    {c.public_reply ? (
                        <div className="rounded-md border border-default p-3 text-body-sm text-primary">
                            {c.public_reply.text}
                            <div className="mt-1 text-label-sm text-success-text">
                                {t('inbox.comments.public_reply_sent')}
                            </div>
                        </div>
                    ) : (
                        <>
                            <Textarea
                                autoResize
                                rows={3}
                                value={pub}
                                maxLength={2000}
                                onChange={(e) => setPub(e.target.value)}
                                placeholder={t(
                                    'inbox.comments.public_placeholder',
                                )}
                                aria-label={t('inbox.comments.public_reply')}
                            />
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    size="sm"
                                    leadingIcon={<Send />}
                                    loading={busy === 'public'}
                                    disabled={!pub.trim()}
                                    onClick={() => send(false)}
                                >
                                    {t('inbox.comments.send')}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="ai-subtle"
                                    leadingIcon={
                                        pub ? <RotateCw /> : <Sparkles />
                                    }
                                    loading={drafting}
                                    onClick={() => draft('public')}
                                >
                                    {t(
                                        pub
                                            ? 'inbox.comments.regenerate'
                                            : 'inbox.comments.ai_suggest',
                                    )}
                                </Button>
                            </div>
                        </>
                    )}
                </section>

                <section className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                        <h3 className="text-label text-primary">
                            {t('inbox.comments.dm_title')}
                        </h3>
                        {c.private_reply_allowed ? (
                            <Badge tone="neutral" size="sm">
                                {t('inbox.comments.dm_left', {
                                    days: formatNumber(daysLeft),
                                })}
                            </Badge>
                        ) : null}
                    </div>
                    {c.private_reply ? (
                        <div className="rounded-md border border-default p-3 text-body-sm text-primary">
                            {c.private_reply.text}
                            <div className="mt-1 text-label-sm text-success-text">
                                {t('inbox.comments.private_reply_sent')}
                            </div>
                        </div>
                    ) : c.private_reply_allowed ? (
                        <>
                            <Textarea
                                autoResize
                                rows={3}
                                value={dm}
                                maxLength={2000}
                                onChange={(e) => setDm(e.target.value)}
                                placeholder={t('inbox.comments.dm_placeholder')}
                                aria-label={t('inbox.comments.dm_title')}
                            />
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    size="sm"
                                    variant="secondary"
                                    leadingIcon={<Send />}
                                    loading={busy === 'dm'}
                                    disabled={!dm.trim()}
                                    onClick={() => send(true)}
                                >
                                    {t('inbox.comments.dm_send')}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    leadingIcon={<Sparkles />}
                                    loading={drafting}
                                    onClick={() => draft('dm')}
                                >
                                    {t('inbox.comments.ai_suggest')}
                                </Button>
                            </div>
                            <p className="text-caption text-tertiary">
                                {t('inbox.comments.dm_rule')}
                            </p>
                        </>
                    ) : (
                        <p className="text-caption text-tertiary">
                            {t('inbox.comments.dm_expired')}
                        </p>
                    )}
                </section>
            </div>
        </div>
    );
}

/** Comments (Figma 05 Comments 33:2324): post rail · comment stream · reply/DM/hide detail panel. */
export default function CommentsIndex({
    filters,
    comments,
    posts,
    stats,
    selected,
}: Props) {
    const t = useT();
    const { props } = usePage();
    const workspaceId = props.workspace?.id ?? null;
    const wide = useMediaQuery('(min-width: 1280px)', true);
    const [items, setItems] = React.useState(comments.data);
    const [cursor, setCursor] = React.useState(
        comments.meta?.next_cursor ?? null,
    );
    const [loadingMore, setLoadingMore] = React.useState(false);
    const [activeId, setActiveId] = React.useState<string | null>(
        selected?.id ?? filters.comment ?? comments.data[0]?.id ?? null,
    );
    const appending = React.useRef(false);
    const [q, setQ] = React.useState(filters.q ?? '');

    React.useEffect(() => {
        setItems((prev) =>
            appending.current
                ? [
                      ...prev,
                      ...comments.data.filter(
                          (c) => !prev.some((p) => p.id === c.id),
                      ),
                  ]
                : comments.data,
        );
        appending.current = false;
        setCursor(comments.meta?.next_cursor ?? null);
    }, [comments]);

    const apply = (f: Filters) =>
        router.get(
            index.url({ query: clean(f) }),
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );

    React.useEffect(() => {
        if ((filters.q ?? '') === q) {
            return;
        }

        const id = window.setTimeout(
            () => apply({ ...filters, q: q || undefined }),
            350,
        );

        return () => window.clearTimeout(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q]);

    useInboxChannel(workspaceId ? `workspace.${workspaceId}` : null, {
        'comment.updated': ((c: Comment) =>
            setItems((prev) =>
                prev.map((x) => (x.id === c.id ? { ...x, ...c } : x)),
            )) as never,
    });

    const active =
        items.find((c) => c.id === activeId) ??
        (selected && selected.id === activeId ? selected : null);
    const status = filters.status ?? 'all';
    const channelTabs: [string | undefined, string, number][] = [
        [undefined, t('inbox.comments.all_channels'), stats.all_count],
        ['fb_comments', t('inbox.comments.facebook'), stats.facebook],
        ['instagram', t('inbox.comments.instagram'), stats.instagram],
    ];
    const kpis: [number | string, string][] = [
        [stats.today, t('inbox.comments.stat_today')],
        [
            stats.all_count
                ? `${Math.round((stats.ai_replied / stats.all_count) * 100)}%`
                : '0%',
            t('inbox.comments.stat_ai'),
        ],
        [stats.unreplied, t('inbox.comments.stat_unreplied')],
        [stats.dm_sent, t('inbox.comments.stat_dm')],
    ];

    return (
        <>
            <Head title={t('inbox.comments.title')} />
            <div className="flex h-[calc(100dvh-65px-87px)] min-h-0 flex-col md:h-[calc(100dvh-64px)]">
                <header className="flex shrink-0 flex-wrap items-center gap-x-8 gap-y-3 border-b border-default bg-surface px-6 pt-5 pb-3">
                    <div className="min-w-0 flex-1">
                        <h1 className="text-h3 text-primary">
                            {t('inbox.comments.title')}
                        </h1>
                        <p className="max-w-xl text-body-sm text-secondary">
                            {t('inbox.comments.subtitle')}
                        </p>
                    </div>
                    <dl className="flex gap-8">
                        {kpis.map(([v, label]) => (
                            <div key={label} className="flex flex-col">
                                <dd className="text-h4 text-primary tabular">
                                    {typeof v === 'number'
                                        ? formatNumber(v)
                                        : formatNumber(parseInt(v, 10)) + '%'}
                                </dd>
                                <dt className="text-caption text-secondary">
                                    {label}
                                </dt>
                            </div>
                        ))}
                    </dl>
                    <nav
                        className="scrollbar-none flex w-full gap-6 overflow-x-auto"
                        aria-label={t('inbox.rail.channels')}
                    >
                        {channelTabs.map(([ch, label, n]) => (
                            <button
                                key={label}
                                type="button"
                                onClick={() =>
                                    apply({
                                        ...filters,
                                        channel: ch,
                                        post: undefined,
                                    })
                                }
                                className={cn(
                                    'relative flex h-10 shrink-0 items-center gap-2 text-label',
                                    filters.channel === ch
                                        ? 'text-primary after:absolute after:inset-x-0 after:-bottom-3 after:h-0.5 after:bg-brand'
                                        : 'text-secondary hover:text-primary',
                                )}
                            >
                                {ch ? (
                                    <ChannelLogo channel={kind(ch)} size={16} />
                                ) : (
                                    <MessageCircle className="size-4" />
                                )}
                                {label}
                                <span
                                    className={cn(
                                        'rounded-full px-1.5 text-label-sm tabular',
                                        filters.channel === ch
                                            ? 'bg-brand text-on-brand'
                                            : 'bg-subtle text-secondary',
                                    )}
                                >
                                    {formatNumber(n)}
                                </span>
                            </button>
                        ))}
                    </nav>
                </header>
                <div className="flex min-h-0 flex-1">
                    {wide ? (
                        <PostRail
                            posts={posts}
                            filters={filters}
                            onChange={apply}
                        />
                    ) : null}
                    <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas">
                        <div className="flex shrink-0 flex-col gap-3 border-b border-default bg-surface px-5 py-3">
                            <div className="scrollbar-none flex gap-1 overflow-x-auto">
                                {STATUS_TABS.map(([key, label, statKey]) => (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() =>
                                            apply({
                                                ...filters,
                                                status:
                                                    key === 'all'
                                                        ? undefined
                                                        : key,
                                            })
                                        }
                                        className={cn(
                                            'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-label',
                                            status === key
                                                ? 'bg-brand-subtle text-brand-text'
                                                : 'text-secondary hover:bg-hover',
                                        )}
                                    >
                                        {t(`inbox.comments.${label}`)}
                                        <span className="text-label-sm tabular opacity-80">
                                            {formatNumber(stats[statKey])}
                                        </span>
                                    </button>
                                ))}
                            </div>
                            <SearchInput
                                size="sm"
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                onClear={() => setQ('')}
                                placeholder={t('inbox.list.search')}
                            />
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto p-5">
                            <div className="mx-auto flex max-w-3xl flex-col gap-3">
                                {items.length === 0 ? (
                                    posts.length === 0 && !filters.q ? (
                                        <EmptyState
                                            icon={<MessageCircle />}
                                            tone="brand"
                                            title={t(
                                                'inbox.comments.no_channels_title',
                                            )}
                                            description={t(
                                                'inbox.comments.no_channels_desc',
                                            )}
                                        />
                                    ) : (
                                        <EmptyState
                                            icon={<MessageCircle />}
                                            tone="success"
                                            title={t(
                                                'inbox.comments.empty_title',
                                            )}
                                            description={t(
                                                'inbox.comments.empty_desc',
                                            )}
                                        />
                                    )
                                ) : (
                                    items.map((c) => (
                                        <CommentCard
                                            key={c.id}
                                            c={c}
                                            active={c.id === activeId}
                                            onSelect={() => setActiveId(c.id)}
                                        />
                                    ))
                                )}
                                {cursor ? (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        loading={loadingMore}
                                        onClick={() => {
                                            appending.current = true;
                                            setLoadingMore(true);
                                            router.reload({
                                                data: { cursor },
                                                only: ['comments'],
                                                onFinish: () =>
                                                    setLoadingMore(false),
                                            });
                                        }}
                                    >
                                        {t('inbox.list.load_more')}
                                    </Button>
                                ) : null}
                            </div>
                        </div>
                    </main>
                    {active && wide ? (
                        <aside className="w-[360px] shrink-0 border-s border-default">
                            <DetailPanel
                                c={active}
                                onClose={() => setActiveId(null)}
                            />
                        </aside>
                    ) : null}
                    {!wide ? (
                        <Sheet
                            open={Boolean(active)}
                            onOpenChange={(o) => !o && setActiveId(null)}
                        >
                            <SheetContent
                                side="right"
                                width="sm"
                                className="p-0"
                            >
                                <SheetTitle className="sr-only">
                                    {t('inbox.comments.detail')}
                                </SheetTitle>
                                {active ? (
                                    <DetailPanel
                                        c={active}
                                        onClose={() => setActiveId(null)}
                                    />
                                ) : null}
                            </SheetContent>
                        </Sheet>
                    ) : null}
                    {!active && wide ? (
                        <aside className="hidden w-[360px] shrink-0 items-center justify-center border-s border-default bg-surface 2xl:flex">
                            <EmptyState
                                size="sm"
                                icon={<MessageSquareReply />}
                                title={t('inbox.comments.select')}
                                description={t('inbox.comments.select_desc')}
                            />
                        </aside>
                    ) : null}
                </div>
            </div>
        </>
    );
}

CommentsIndex.layout = () => ({
    breadcrumbs: [{ label: translate('inbox.comments.title') }],
    content: 'full',
});
