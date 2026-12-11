import { router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Bot,
    Check,
    ChevronDown,
    Clock,
    MoreVertical,
    PanelRight,
    RotateCcw,
    Sparkles,
    UserRound,
    UserX,
} from 'lucide-react';
import * as React from 'react';
import {
    Avatar,
    Button,
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
    IconButton,
    StatusPill,
} from '@/components/ui';
import { useT } from '@/i18n';
import { formatDate, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
    assign,
    giveBack,
    status as setStatus,
    takeover,
} from '@/routes/inbox/conversations';
import { WindowChip } from './composer';
import { MessageBubble, NoteBubble } from './message-bubble';
import type { Conversation, Member, Message, Note } from './types';
import { channelKind, dhakaDay, handoffReasonLabel } from './utils';

const opts = { preserveScroll: true, preserveState: true } as const;

export function AssignMenu({
    conversation,
    members,
    meId,
    canAssignOthers,
}: {
    conversation: Conversation;
    members: Member[];
    meId: string | undefined;
    canAssignOthers: boolean;
}) {
    const t = useT();
    const a = conversation.assignee;
    const to = (assignee_id: string | null) =>
        router.post(assign.url(conversation.id), { assignee_id }, opts);

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="secondary"
                    size="sm"
                    className="gap-1.5 ps-1.5"
                >
                    {a ? (
                        <Avatar name={a.name} src={a.avatar_url} size="xs" />
                    ) : (
                        <UserRound className="size-4" />
                    )}
                    <span className="hidden max-w-28 truncate 2xl:inline">
                        {a ? a.name : t('inbox.assign.unassigned')}
                    </span>
                    <ChevronDown className="size-4 text-secondary" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>{t('inbox.assign.title')}</DropdownMenuLabel>
                {meId && a?.id !== meId ? (
                    <DropdownMenuItem onSelect={() => to(meId)}>
                        <UserRound className="size-4" />
                        {t('inbox.assign.me')}
                    </DropdownMenuItem>
                ) : null}
                {canAssignOthers
                    ? members
                          .filter((m) => m.user_id !== meId)
                          .map((m) => (
                              <DropdownMenuItem
                                  key={m.user_id}
                                  onSelect={() => to(m.user_id)}
                              >
                                  <Avatar
                                      name={m.name}
                                      src={m.avatar_url}
                                      size="xs"
                                      status={m.availability}
                                  />
                                  <span className="flex-1 truncate">
                                      {m.name}
                                  </span>
                                  <span className="text-caption text-tertiary">
                                      {t('inbox.assign.open_count', {
                                          count: formatNumber(m.open_count),
                                      })}
                                  </span>
                                  {a?.id === m.user_id ? (
                                      <Check className="size-4 text-brand" />
                                  ) : null}
                              </DropdownMenuItem>
                          ))
                    : null}
                {a && (canAssignOthers || a.id === meId) ? (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => to(null)}>
                            <UserX className="size-4" />
                            {t('inbox.assign.unassign')}
                        </DropdownMenuItem>
                    </>
                ) : null}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** Thread header: contact, AI/Human pill, window, collision hint, assign, resolve. */
export function ThreadHeader({
    conversation,
    members,
    meId,
    canAssignOthers,
    typingName,
    onBack,
    onTogglePanel,
    mobile,
}: {
    conversation: Conversation;
    members: Member[];
    meId: string | undefined;
    canAssignOthers: boolean;
    typingName: string | null;
    onBack?: () => void;
    onTogglePanel?: () => void;
    mobile?: boolean;
}) {
    const t = useT();
    const closed = conversation.status === 'closed';
    const c = conversation;

    return (
        <header
            className={cn(
                'flex shrink-0 items-center gap-3 border-b border-default bg-surface',
                mobile ? 'h-16 px-2' : 'h-[72px] px-6',
            )}
        >
            {onBack ? (
                <IconButton
                    label={t('inbox.thread.back')}
                    icon={<ArrowLeft className="rtl:-scale-x-100" />}
                    onClick={onBack}
                    size="sm"
                />
            ) : null}
            <Avatar
                name={c.contact?.name}
                src={c.contact?.avatar_url}
                size={mobile ? 'md' : 'lg'}
                channel={channelKind(c.channel_type)}
            />
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                    <h2 className="truncate text-title text-primary">
                        {c.contact?.name}
                    </h2>
                    {!mobile ? (
                        <StatusPill
                            status={c.ai_mode === 'ai' ? 'ai' : 'human'}
                            label={t(
                                c.ai_mode === 'ai'
                                    ? 'inbox.thread.ai_agent'
                                    : 'inbox.thread.human',
                            )}
                        />
                    ) : null}
                    {typingName && !mobile ? (
                        <span className="inline-flex h-6 items-center gap-1 rounded-full bg-warning-subtle px-2 text-label-sm text-warning-text">
                            <span className="size-1.5 animate-pulse rounded-full bg-warning" />
                            {t('inbox.thread.viewing', { name: typingName })}
                        </span>
                    ) : null}
                </div>
                <div className="flex min-w-0 items-center gap-2 text-caption whitespace-nowrap text-secondary">
                    {mobile ? (
                        <>
                            <span className="truncate">
                                {t(`inbox.channel.${c.channel_type}`)}
                            </span>
                            <WindowChip conversation={c} compact />
                        </>
                    ) : (
                        <>
                            <span className="truncate">
                                {t(`inbox.channel.${c.channel_type}`)}
                                {c.channel?.name ? ` · ${c.channel.name}` : ''}
                            </span>
                        </>
                    )}
                </div>
            </div>
            {!mobile ? (
                <AssignMenu
                    conversation={c}
                    members={members}
                    meId={meId}
                    canAssignOthers={canAssignOthers}
                />
            ) : null}
            {!mobile ? (
                closed ? (
                    <Button
                        size="sm"
                        variant="secondary"
                        leadingIcon={<RotateCcw />}
                        onClick={() =>
                            router.patch(
                                setStatus.url(c.id),
                                { status: 'open' },
                                opts,
                            )
                        }
                    >
                        {t('inbox.thread.reopen')}
                    </Button>
                ) : (
                    <Button
                        size="sm"
                        leadingIcon={<Check />}
                        onClick={() =>
                            router.patch(
                                setStatus.url(c.id),
                                { status: 'closed' },
                                opts,
                            )
                        }
                    >
                        {t('inbox.thread.resolve')}
                    </Button>
                )
            ) : null}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <IconButton
                        label={t('inbox.thread.more')}
                        icon={<MoreVertical />}
                        size="sm"
                    />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                    {c.ai_mode === 'ai' ? (
                        <DropdownMenuItem
                            onSelect={() =>
                                router.post(
                                    takeover.url(c.id),
                                    { assign_to_me: true },
                                    opts,
                                )
                            }
                        >
                            <UserRound className="size-4" />
                            {t('inbox.banner.take_over')}
                        </DropdownMenuItem>
                    ) : (
                        <DropdownMenuItem
                            onSelect={() =>
                                router.post(giveBack.url(c.id), {}, opts)
                            }
                        >
                            <Bot className="size-4" />
                            {t('inbox.banner.give_back')}
                        </DropdownMenuItem>
                    )}
                    {mobile ? (
                        closed ? (
                            <DropdownMenuItem
                                onSelect={() =>
                                    router.patch(
                                        setStatus.url(c.id),
                                        { status: 'open' },
                                        opts,
                                    )
                                }
                            >
                                <RotateCcw className="size-4" />
                                {t('inbox.thread.reopen')}
                            </DropdownMenuItem>
                        ) : (
                            <DropdownMenuItem
                                onSelect={() =>
                                    router.patch(
                                        setStatus.url(c.id),
                                        { status: 'closed' },
                                        opts,
                                    )
                                }
                            >
                                <Check className="size-4" />
                                {t('inbox.thread.resolve')}
                            </DropdownMenuItem>
                        )
                    ) : null}
                    {c.status !== 'pending' && !closed ? (
                        <DropdownMenuItem
                            onSelect={() =>
                                router.patch(
                                    setStatus.url(c.id),
                                    { status: 'pending' },
                                    opts,
                                )
                            }
                        >
                            <Clock className="size-4" />
                            {t('inbox.thread.snooze')}
                        </DropdownMenuItem>
                    ) : null}
                    {mobile && meId && c.assignee?.id !== meId ? (
                        <DropdownMenuItem
                            onSelect={() =>
                                router.post(
                                    assign.url(c.id),
                                    { assignee_id: meId },
                                    opts,
                                )
                            }
                        >
                            <UserRound className="size-4" />
                            {t('inbox.assign.me')}
                        </DropdownMenuItem>
                    ) : null}
                    {onTogglePanel ? (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={onTogglePanel}>
                                <PanelRight className="size-4" />
                                {t('inbox.thread.customer_info')}
                            </DropdownMenuItem>
                        </>
                    ) : null}
                </DropdownMenuContent>
            </DropdownMenu>
        </header>
    );
}

/** Takeover / handoff / AI banner under the header (Figma: "আপনি চ্যাটটি নিয়েছেন · AI বিরতিতে"). */
export function HandoffBanner({
    conversation,
    meId,
    mobile,
}: {
    conversation: Conversation;
    meId: string | undefined;
    mobile?: boolean;
}) {
    const t = useT();
    const c = conversation;

    if (c.status === 'closed') {
        return null;
    }

    if (c.ai_mode === 'human') {
        const mine = !c.assignee || c.assignee.id === meId;
        const reason =
            handoffReasonLabel(t, c.handoff_reason) ??
            (c.ai_paused_reason === 'echo'
                ? t('inbox.banner.paused_echo')
                : c.ai_paused_reason
                  ? t('inbox.banner.paused_takeover')
                  : null);

        return (
            <div
                className={cn(
                    'flex shrink-0 items-start gap-3 border-b',
                    c.needs_human && !c.assignee
                        ? 'border-warning/30 bg-warning-subtle'
                        : 'border-default bg-subtle',
                    mobile ? 'px-3 py-2' : 'px-6 py-3',
                )}
            >
                <span
                    className={cn(
                        'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full',
                        c.needs_human && !c.assignee
                            ? 'bg-warning/15 text-warning-text'
                            : 'bg-brand-subtle text-brand-text',
                    )}
                >
                    {c.needs_human ? (
                        <AlertTriangle className="size-4" />
                    ) : (
                        <UserRound className="size-4" />
                    )}
                </span>
                <div className="min-w-0 flex-1">
                    <div className="text-label text-primary">
                        {mobile
                            ? t('inbox.banner.human_mobile')
                            : c.needs_human && !c.assignee
                              ? t('inbox.banner.needs_human_title')
                              : mine
                                ? t('inbox.banner.human_title')
                                : t('inbox.banner.human_title_other', {
                                      name: c.assignee?.name ?? '',
                                  })}
                    </div>
                    {reason && !mobile ? (
                        <div className="truncate text-caption text-secondary">
                            {t('inbox.banner.reason', { reason })}
                        </div>
                    ) : null}
                    {c.handoff_summary && !mobile ? (
                        <div className="mt-1 flex gap-1 text-caption text-secondary">
                            <Sparkles className="mt-0.5 size-3 shrink-0 text-accent" />
                            <span className="line-clamp-2">
                                <span className="text-accent-text">
                                    {t('inbox.banner.summary')}:
                                </span>{' '}
                                {c.handoff_summary}
                            </span>
                        </div>
                    ) : null}
                </div>
                <Button
                    size={mobile ? 'xs' : 'sm'}
                    variant="ai-subtle"
                    leadingIcon={<Bot />}
                    onClick={() => router.post(giveBack.url(c.id), {}, opts)}
                >
                    {t('inbox.banner.give_back')}
                </Button>
            </div>
        );
    }

    if (mobile) {
        return null;
    }

    return (
        <div className="flex shrink-0 items-center gap-3 border-b border-default bg-accent-subtle/50 px-6 py-2.5">
            <Bot className="size-4 shrink-0 text-accent" />
            <div className="min-w-0 flex-1">
                <span className="text-label text-primary">
                    {t('inbox.banner.ai_title')}
                </span>
                <span className="ms-2 hidden text-caption text-secondary lg:inline">
                    {t('inbox.banner.ai_desc')}
                </span>
            </div>
            <Button
                size="sm"
                variant="secondary"
                leadingIcon={<UserRound />}
                onClick={() =>
                    router.post(
                        takeover.url(c.id),
                        { assign_to_me: true },
                        opts,
                    )
                }
            >
                {t('inbox.banner.take_over')}
            </Button>
        </div>
    );
}

type Item =
    | { kind: 'message'; at: string; m: Message }
    | { kind: 'note'; at: string; n: Note };

/** Scrollable message history with day separators, notes interleaved, "load older" at top. */
export function MessageList({
    messages,
    notes,
    hasOlder,
    loadingOlder,
    onLoadOlder,
    onRetry,
    typingName,
    mobile,
}: {
    messages: Message[];
    notes: Note[];
    hasOlder: boolean;
    loadingOlder: boolean;
    onLoadOlder: () => void;
    onRetry: (m: Message) => void;
    typingName: string | null;
    mobile?: boolean;
}) {
    const t = useT();
    const ref = React.useRef<HTMLDivElement>(null);
    const stick = React.useRef(true);
    const prevHeight = React.useRef(0);
    const firstId = messages[0]?.id;
    const lastId = messages[messages.length - 1]?.id;

    const items = React.useMemo<Item[]>(() => {
        const list: Item[] = [
            ...messages.map((m) => ({
                kind: 'message' as const,
                at: m.sent_at,
                m,
            })),
            ...notes.map((n) => ({
                kind: 'note' as const,
                at: n.created_at,
                n,
            })),
        ];

        return list.sort(
            (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
        );
    }, [messages, notes]);

    // Keep position when older history is prepended; stick to the bottom for new messages.
    React.useLayoutEffect(() => {
        const el = ref.current;

        if (!el) {
            return;
        }

        if (
            prevHeight.current &&
            el.scrollHeight > prevHeight.current &&
            el.scrollTop < 40
        ) {
            el.scrollTop = el.scrollHeight - prevHeight.current;
        }

        prevHeight.current = el.scrollHeight;
    }, [firstId]);

    React.useLayoutEffect(() => {
        const el = ref.current;

        if (el && stick.current) {
            el.scrollTop = el.scrollHeight;
        }

        if (el) {
            prevHeight.current = el.scrollHeight;
        }
    }, [lastId, notes.length]);

    const today = dhakaDay(Date.now());
    const yesterday = dhakaDay(Date.now() - 86400_000);
    let lastDay = '';

    return (
        <div
            ref={ref}
            className={cn(
                'min-h-0 flex-1 overflow-y-auto bg-surface',
                mobile ? 'px-3 py-3' : 'px-6 py-5',
            )}
            onScroll={(e) => {
                const el = e.currentTarget;
                stick.current =
                    el.scrollHeight - el.scrollTop - el.clientHeight < 80;

                if (el.scrollTop < 60 && hasOlder && !loadingOlder) {
                    onLoadOlder();
                }
            }}
            aria-live="polite"
        >
            <div className="mx-auto flex max-w-3xl flex-col gap-3">
                {hasOlder ? (
                    <div className="flex justify-center">
                        <Button
                            size="xs"
                            variant="ghost"
                            loading={loadingOlder}
                            onClick={onLoadOlder}
                        >
                            {t(
                                loadingOlder
                                    ? 'inbox.thread.loading_older'
                                    : 'inbox.thread.load_older',
                            )}
                        </Button>
                    </div>
                ) : (
                    <div className="py-1 text-center text-caption text-tertiary">
                        {t('inbox.thread.start')}
                    </div>
                )}
                {items.map((it) => {
                    const day = dhakaDay(it.at);
                    const sep =
                        day !== lastDay ? (
                            <div
                                key={`d-${day}`}
                                className="flex items-center gap-3 py-1 text-caption text-tertiary"
                            >
                                <span className="flex-1 border-t border-subtle" />
                                {day === today
                                    ? t('inbox.thread.today')
                                    : day === yesterday
                                      ? t('inbox.thread.yesterday')
                                      : formatDate(it.at)}
                                <span className="flex-1 border-t border-subtle" />
                            </div>
                        ) : null;
                    lastDay = day;

                    return (
                        <React.Fragment
                            key={
                                it.kind === 'message' ? it.m.id : `n-${it.n.id}`
                            }
                        >
                            {sep}
                            {it.kind === 'message' ? (
                                <MessageBubble
                                    m={it.m}
                                    onRetry={onRetry}
                                    canRetry={it.m.sender_type !== 'customer'}
                                />
                            ) : (
                                <NoteBubble note={it.n} />
                            )}
                        </React.Fragment>
                    );
                })}
                {typingName ? (
                    <div className="text-caption text-warning-text">
                        {t('inbox.thread.typing', { name: typingName })}
                    </div>
                ) : null}
            </div>
        </div>
    );
}
