import { Head, router, usePage } from '@inertiajs/react';
import { MessagesSquare, PanelLeftOpen } from 'lucide-react';
import * as React from 'react';
import { Composer } from '@/components/inbox/composer';
import type { ComposerSubmit } from '@/components/inbox/composer';
import { ContactPanel, createOrderUrl } from '@/components/inbox/contact-panel';
import { ConversationList } from '@/components/inbox/conversation-list';
import {
    HandoffBanner,
    MessageList,
    ThreadHeader,
} from '@/components/inbox/thread';
import type {
    ChannelRef,
    Contact,
    ContactOrder,
    Conversation,
    InboxCounts,
    InboxFilters,
    Member,
    Message,
    Note,
    Paginated,
    Tag,
    Template,
} from '@/components/inbox/types';
import {
    useInboxChannel,
    useTypingWhisper,
} from '@/components/inbox/use-inbox-realtime';
import {
    jsonFetch,
    newClientId,
    upsertMessage,
    useMediaQuery,
} from '@/components/inbox/utils';
import { ViewsRail } from '@/components/inbox/views-rail';
import { useSidebar } from '@/components/shell/sidebar-state';
import {
    EmptyState,
    IconButton,
    Sheet,
    SheetContent,
    SheetTitle,
    toast,
} from '@/components/ui';
import { t as translate, useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { index } from '@/routes/inbox';
import { messages as olderMessages, read } from '@/routes/inbox/conversations';
import { retry, store as storeMessage } from '@/routes/inbox/messages';
import { store as storeNote } from '@/routes/inbox/notes';

type Selected = {
    conversation: Conversation;
    messages: { data: Message[]; next_cursor: string | null };
    notes: Note[];
    contact: Contact | null;
    orders: ContactOrder[];
    templates: Template[];
};

type Props = {
    filters: InboxFilters;
    conversations: Paginated<Conversation>;
    counts: InboxCounts;
    tags: Tag[];
    members: Member[];
    channels: ChannelRef[];
    selected: Selected | null;
    can: { assign_others: boolean; manage_tags: boolean };
};

const RELOAD_LIST = ['conversations', 'counts'];

function cleanFilters(f: InboxFilters): Record<string, string> {
    return Object.fromEntries(
        Object.entries(f).filter(
            ([, v]) => v !== undefined && v !== null && v !== '' && v !== false,
        ),
    ) as Record<string, string>;
}

export default function InboxIndex({
    filters,
    conversations,
    counts,
    tags,
    members,
    channels,
    selected,
    can,
}: Props) {
    const t = useT();
    const { props } = usePage();
    const me = props.auth.user as { id: string; name: string } | null;
    const workspaceId = props.workspace?.id ?? null;
    const sidebar = useSidebar();
    const isMobile = !useMediaQuery('(min-width: 768px)', true);
    const wideRail = useMediaQuery('(min-width: 1600px)');
    const midRail = useMediaQuery('(min-width: 1280px)', true);
    const panelInline = useMediaQuery('(min-width: 1360px)', true);
    const [railHidden, setRailHidden] = React.useState(false);
    const showRail = !railHidden && (wideRail || (midRail && !sidebar.open));
    const [panelOpen, setPanelOpen] = React.useState(false);

    // ── Conversation list (with "load more" pages and realtime patches) ──
    const [items, setItems] = React.useState<Conversation[]>(
        conversations.data,
    );
    const [cursor, setCursor] = React.useState<string | null>(
        conversations.meta?.next_cursor ?? null,
    );
    const [loadingMore, setLoadingMore] = React.useState(false);
    const [listLoading, setListLoading] = React.useState(false);
    const appending = React.useRef(false);

    React.useEffect(() => {
        if (appending.current) {
            appending.current = false;
            setItems((prev) => [
                ...prev,
                ...conversations.data.filter(
                    (c) => !prev.some((p) => p.id === c.id),
                ),
            ]);
        } else {
            setItems(conversations.data);
        }

        setCursor(conversations.meta?.next_cursor ?? null);
    }, [conversations]);

    const applyFilters = (next: InboxFilters) => {
        setListLoading(true);
        router.get(
            index.url({ query: cleanFilters(next) }),
            {},
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onFinish: () => setListLoading(false),
            },
        );
    };

    const loadMore = () => {
        if (!cursor) {
            return;
        }

        appending.current = true;
        setLoadingMore(true);
        router.reload({
            data: { cursor },
            only: ['conversations'],
            preserveUrl: true,
            onFinish: () => setLoadingMore(false),
        });
    };

    // ── Selected thread state ──
    const conv = selected?.conversation ?? null;
    const [conversation, setConversation] = React.useState<Conversation | null>(
        conv,
    );
    const [messages, setMessages] = React.useState<Message[]>(
        selected?.messages.data ?? [],
    );
    const [olderCursor, setOlderCursor] = React.useState<string | null>(
        selected?.messages.next_cursor ?? null,
    );
    const [notes, setNotes] = React.useState<Note[]>(selected?.notes ?? []);
    const [loadingOlder, setLoadingOlder] = React.useState(false);
    const [sending, setSending] = React.useState(false);
    const currentId = React.useRef<string | null>(conv?.id ?? null);

    React.useEffect(() => {
        const switched =
            currentId.current !== (selected?.conversation.id ?? null);
        currentId.current = selected?.conversation.id ?? null;
        setConversation(selected?.conversation ?? null);
        setNotes(selected?.notes ?? []);

        if (switched) {
            setMessages(selected?.messages.data ?? []);
            setOlderCursor(selected?.messages.next_cursor ?? null);
        } else {
            setMessages((prev) =>
                (selected?.messages.data ?? []).reduce(
                    upsertMessage,
                    prev.filter((m) => !m.id.startsWith('tmp-')),
                ),
            );
        }
    }, [selected]);

    const loadOlder = async () => {
        if (!conversation || !olderCursor || loadingOlder) {
            return;
        }

        setLoadingOlder(true);

        try {
            const res = await jsonFetch<{
                data: Message[];
                meta: { next_cursor: string | null };
            }>(
                olderMessages.url(conversation.id, {
                    query: { cursor: olderCursor },
                }),
            );
            setMessages((prev) => res.data.reduce(upsertMessage, prev));
            setOlderCursor(res.meta.next_cursor);
        } catch {
            toast.error(t('inbox.thread.error'));
        } finally {
            setLoadingOlder(false);
        }
    };

    // ── Realtime ──
    const reloadTimer = React.useRef<number | undefined>(undefined);
    const scheduleReload = (only: string[]) => {
        window.clearTimeout(reloadTimer.current);
        reloadTimer.current = window.setTimeout(
            () => router.reload({ only, preserveUrl: true } as never),
            600,
        );
    };

    useInboxChannel(workspaceId ? `workspace.${workspaceId}` : null, {
        'conversation.updated': ((c: Conversation) => {
            setItems((prev) =>
                prev.some((x) => x.id === c.id)
                    ? prev.map((x) => (x.id === c.id ? { ...x, ...c } : x))
                    : prev,
            );
            scheduleReload(['counts']);
        }) as never,
        'conversation.created': (() => scheduleReload(RELOAD_LIST)) as never,
        'message.created': ((m: Message) => {
            setItems((prev) => {
                if (!prev.some((x) => x.id === m.conversation_id)) {
                    scheduleReload(RELOAD_LIST);
                }

                return prev;
            });
        }) as never,
    });

    useInboxChannel(conversation ? `conversation.${conversation.id}` : null, {
        'message.created': ((m: Message) => {
            setMessages((prev) => upsertMessage(prev, m));

            if (
                m.direction === 'inbound' &&
                document.visibilityState === 'visible'
            ) {
                router.post(read.url(m.conversation_id), {}, {
                    preserveScroll: true,
                    preserveState: true,
                    only: ['counts'],
                } as never);
            }
        }) as never,
        'message.updated': ((m: Message) =>
            setMessages((prev) => upsertMessage(prev, m))) as never,
        'note.created': ((n: Note) =>
            setNotes((prev) =>
                prev.some((x) => x.id === n.id) ? prev : [...prev, n],
            )) as never,
        'note.deleted': ((p: { id: string }) =>
            setNotes((prev) => prev.filter((x) => x.id !== p.id))) as never,
        'conversation.updated': ((c: Conversation) =>
            setConversation((prev) =>
                prev && prev.id === c.id ? { ...prev, ...c } : prev,
            )) as never,
    });

    const { typing, notifyTyping } = useTypingWhisper(
        conversation?.id ?? null,
        me,
    );

    // ── Actions ──
    const submit = ({ mode, text, files }: ComposerSubmit): Promise<boolean> =>
        new Promise((resolve) => {
            if (!conversation) {
                return resolve(false);
            }

            setSending(true);
            const opts = {
                preserveScroll: true,
                preserveState: true,
                only: ['selected', 'conversations', 'counts'],
                onSuccess: () => resolve(true),
                onError: () => resolve(false),
                onFinish: () => setSending(false),
            };

            if (mode === 'note') {
                router.post(
                    storeNote.url(conversation.id),
                    { body: text },
                    opts,
                );

                return;
            }

            const client_message_id = newClientId();
            setMessages((prev) =>
                upsertMessage(prev, {
                    id: `tmp-${client_message_id}`,
                    conversation_id: conversation.id,
                    direction: 'outbound',
                    sender_type: 'agent',
                    sender: me
                        ? { id: me.id, name: me.name, avatar_url: null }
                        : null,
                    content: { type: 'text', text },
                    text,
                    delivery_status: 'pending',
                    error: null,
                    ai_meta: null,
                    client_message_id,
                    sent_at: new Date().toISOString(),
                    created_at: null,
                }),
            );
            router.post(
                storeMessage.url(conversation.id),
                { text: text || null, client_message_id, attachments: files },
                {
                    ...opts,
                    forceFormData: files.length > 0,
                    onError: () => {
                        setMessages((prev) =>
                            prev.filter(
                                (m) => m.id !== `tmp-${client_message_id}`,
                            ),
                        );
                        resolve(false);
                    },
                },
            );
        });

    const onRetry = (m: Message) => {
        if (conversation) {
            router.post(
                retry.url({ conversation: conversation.id, message: m.id }),
                {},
                {
                    preserveScroll: true,
                    preserveState: true,
                    only: ['selected'],
                },
            );
        }
    };

    const back = () =>
        router.get(
            index.url({ query: cleanFilters(filters) }),
            {},
            { preserveState: true },
        );
    const hasChannels = channels.length > 0;
    const contact = selected?.contact ?? null;
    const orders = selected?.orders ?? [];

    const thread = conversation ? (
        <section
            className="flex min-w-0 flex-1 flex-col bg-surface"
            aria-label={conversation.contact?.name}
        >
            <ThreadHeader
                conversation={conversation}
                members={members}
                meId={me?.id}
                canAssignOthers={can.assign_others}
                typingName={typing?.name ?? null}
                onBack={isMobile ? back : undefined}
                onTogglePanel={
                    !panelInline ? () => setPanelOpen(true) : undefined
                }
                mobile={isMobile}
            />
            <HandoffBanner
                conversation={conversation}
                meId={me?.id}
                mobile={isMobile}
            />
            <MessageList
                messages={messages}
                notes={notes}
                hasOlder={Boolean(olderCursor)}
                loadingOlder={loadingOlder}
                onLoadOlder={loadOlder}
                onRetry={onRetry}
                typingName={typing?.name ?? null}
                mobile={isMobile}
            />
            <Composer
                conversation={conversation}
                templates={selected?.templates ?? []}
                sending={sending}
                onSubmit={submit}
                onTyping={notifyTyping}
                createOrderHref={createOrderUrl(conversation, contact?.id)}
                mobile={isMobile}
            />
        </section>
    ) : (
        <section className="hidden min-w-0 flex-1 items-center justify-center bg-canvas md:flex">
            <EmptyState
                icon={<MessagesSquare />}
                tone="brand"
                title={t('inbox.thread.select_title')}
                description={t('inbox.thread.select_desc')}
            />
        </section>
    );

    return (
        <>
            <Head
                title={
                    conversation?.contact?.name
                        ? `${conversation.contact.name} · ${t('inbox.title')}`
                        : t('inbox.title')
                }
            />
            <div className="flex h-[calc(100dvh-65px-87px)] min-h-0 overflow-hidden border-default md:h-[calc(100dvh-64px)]">
                {showRail ? (
                    <ViewsRail
                        filters={filters}
                        counts={counts}
                        members={members}
                        onChange={applyFilters}
                        onCollapse={() => setRailHidden(true)}
                    />
                ) : null}
                <div
                    className={cn(
                        'min-h-0 w-full shrink-0 border-e border-default bg-surface md:w-[328px]',
                        isMobile && conversation && 'hidden',
                    )}
                >
                    <ConversationList
                        items={items}
                        filters={filters}
                        counts={counts}
                        tags={tags}
                        members={members}
                        selectedId={conversation?.id ?? null}
                        meId={me?.id}
                        hasMore={Boolean(cursor)}
                        loadingMore={loadingMore}
                        onLoadMore={loadMore}
                        onChange={applyFilters}
                        loading={listLoading}
                        hasChannels={hasChannels}
                        mobile={isMobile}
                        headerStart={
                            !showRail && !isMobile && midRail ? (
                                <IconButton
                                    size="xs"
                                    label={t('inbox.rail.views')}
                                    icon={<PanelLeftOpen />}
                                    onClick={() => {
                                        setRailHidden(false);
                                        sidebar.setOpen(false);
                                    }}
                                />
                            ) : null
                        }
                    />
                </div>
                {(!isMobile || conversation) && thread}
                {conversation && panelInline ? (
                    <aside className="w-[312px] shrink-0 border-s border-default bg-surface">
                        <ContactPanel
                            conversation={conversation}
                            contact={contact}
                            orders={orders}
                            allTags={tags}
                        />
                    </aside>
                ) : null}
            </div>
            {conversation && !panelInline ? (
                <Sheet open={panelOpen} onOpenChange={setPanelOpen}>
                    <SheetContent
                        side={isMobile ? 'bottom' : 'right'}
                        width="sm"
                        className={cn('p-0', isMobile && 'h-[85dvh]')}
                    >
                        <SheetTitle className="sr-only">
                            {t('inbox.thread.customer_info')}
                        </SheetTitle>
                        <ContactPanel
                            conversation={conversation}
                            contact={contact}
                            orders={orders}
                            allTags={tags}
                        />
                    </SheetContent>
                </Sheet>
            ) : null}
        </>
    );
}

InboxIndex.layout = () => ({
    breadcrumbs: [{ label: translate('inbox.title') }],
    content: 'full',
});
