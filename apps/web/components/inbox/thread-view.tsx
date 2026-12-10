"use client";

import { ConversationEvent, RT_CHANNELS, type ConversationDetail, type Message, type MessagePage } from "@ecom/contracts";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, Bot, Hand, MessagesSquare, PanelRight, Power, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChannelIcon, CHANNEL_LABEL } from "@/components/ui/channel-icon";
import { CountdownBadge } from "@/components/ui/countdown-badge";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { IconButton } from "@/components/ui/icon-button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useToastError } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { useApiMutation, useApiQuery, useInvalidate, useSetApiData } from "@/lib/query";
import { useRealtimeChannel } from "@/lib/realtime";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { Composer } from "./composer";
import { AiModeButton, AssignMenu, StatusMenu, TagPicker, useConversationActions, type ConversationActions } from "./conversation-actions";
import { compareMessages, dhakaDayKey } from "./inbox-utils";
import { MessageBubble } from "./message-bubble";
import { useApiInfinite } from "./use-infinite-api";

const MESSAGES_QUERY = { limit: 50 } as const;

type MessagesData = InfiniteData<MessagePage, string | null>;

function upsertInto(data: MessagesData | undefined, msg: Message): MessagesData | undefined {
  if (!data || data.pages.length === 0) return data;
  const matches = (m: Message) => m.id === msg.id || (msg.clientMessageId !== null && m.clientMessageId === msg.clientMessageId);
  let replaced = false;
  const pages = data.pages.map((p) => ({
    ...p,
    items: p.items.map((m) => {
      if (!matches(m)) return m;
      replaced = true;
      return msg;
    }),
  }));
  if (!replaced) {
    const first = pages[0];
    if (first) pages[0] = { ...first, items: [msg, ...first.items] };
  }
  return { ...data, pages };
}

function patchInto(data: MessagesData | undefined, match: (m: Message) => boolean, patch: (m: Message) => Message): MessagesData | undefined {
  if (!data) return data;
  return { ...data, pages: data.pages.map((p) => ({ ...p, items: p.items.map((m) => (match(m) ? patch(m) : m)) })) };
}

export function ThreadView({
  conversationId,
  onBack,
  panelOpen,
  onTogglePanel,
  renderPanel,
}: {
  conversationId: string;
  onBack: () => void;
  panelOpen: boolean;
  onTogglePanel: () => void;
  /** Renders the contact panel for the loaded conversation (desktop column or mobile sheet). */
  renderPanel: (conversation: ConversationDetail, actions: ConversationActions) => React.ReactNode;
}) {
  const t = useTranslations("inbox.thread");
  const fmt = useFormat();
  const { me } = useSession();
  const qc = useQueryClient();
  const setData = useSetApiData();
  const invalidate = useInvalidate();
  const toastError = useToastError();
  const actions = useConversationActions(conversationId);

  const detail = useApiQuery("getConversation", { params: { conversationId } });
  const messages = useApiInfinite("listMessages", { params: { conversationId }, query: MESSAGES_QUERY });
  const messagesKey = messages.queryKey;

  const markRead = useApiMutation("markConversationRead", {
    onSuccess: () => void invalidate("conversationCounts", "listConversations"),
  });
  const retry = useApiMutation("retryMessage");

  const [aiTyping, setAiTyping] = React.useState(false);
  const [agentTyping, setAgentTyping] = React.useState<string | null>(null);
  const [lightbox, setLightbox] = React.useState<string | null>(null);
  const typingTimers = React.useRef<{ ai?: ReturnType<typeof setTimeout>; agent?: ReturnType<typeof setTimeout> }>({});

  // Reset per-conversation UI state.
  React.useEffect(() => {
    setAiTyping(false);
    setAgentTyping(null);
    return () => {
      clearTimeout(typingTimers.current.ai);
      clearTimeout(typingTimers.current.agent);
    };
  }, [conversationId]);

  // Mark read when opened and whenever unread inbound arrives while open.
  const unread = detail.data?.unreadCount ?? 0;
  const markReadRef = React.useRef(markRead.mutate);
  markReadRef.current = markRead.mutate;
  React.useEffect(() => {
    if (detail.data && unread > 0 && document.visibilityState === "visible") markReadRef.current({ params: { conversationId } });
  }, [conversationId, unread, detail.data]);

  const updateMessages = React.useCallback(
    (fn: (d: MessagesData | undefined) => MessagesData | undefined) => qc.setQueryData<MessagesData>(messagesKey, fn),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [qc, JSON.stringify(messagesKey)],
  );

  const refreshDetailSoon = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshDetail = React.useCallback(() => {
    if (refreshDetailSoon.current) clearTimeout(refreshDetailSoon.current);
    refreshDetailSoon.current = setTimeout(() => void qc.invalidateQueries({ queryKey: ["getConversation"] }), 250);
  }, [qc]);

  useRealtimeChannel(
    RT_CHANNELS.conversation(conversationId),
    ConversationEvent,
    (evt) => {
      switch (evt.type) {
        case "message.created": {
          updateMessages((d) => upsertInto(d, evt.payload));
          if (evt.payload.senderType === "ai") setAiTyping(false);
          if (evt.payload.direction === "inbound") {
            if (document.visibilityState === "visible") markReadRef.current({ params: { conversationId } });
            refreshDetail(); // window expiry moves with every customer message
          }
          break;
        }
        case "message.content_updated":
          // Transcript / rehosted attachment added to an existing message.
          updateMessages((d) => upsertInto(d, evt.payload));
          break;
        case "message.updated": {
          const p = evt.payload;
          updateMessages((d) =>
            patchInto(
              d,
              (m) => m.id === p.messageId || (p.clientMessageId !== null && m.clientMessageId === p.clientMessageId),
              (m) => ({ ...m, deliveryStatus: p.deliveryStatus, error: p.error }),
            ),
          );
          break;
        }
        case "note.created":
          setData("listNotes", { params: { conversationId } }, (old) =>
            old ? { items: old.items.some((n) => n.id === evt.payload.id) ? old.items : [evt.payload, ...old.items] } : old,
          );
          break;
        case "note.updated":
          setData("listNotes", { params: { conversationId } }, (old) =>
            old ? { items: old.items.map((n) => (n.id === evt.payload.id ? evt.payload : n)) } : old,
          );
          break;
        case "note.deleted":
          setData("listNotes", { params: { conversationId } }, (old) => (old ? { items: old.items.filter((n) => n.id !== evt.payload.noteId) } : old));
          break;
        case "conversation.state":
          setData("getConversation", { params: { conversationId } }, (old) =>
            old ? { ...old, status: evt.payload.status, aiMode: evt.payload.aiMode, handoffReason: evt.payload.handoffReason } : old,
          );
          refreshDetail();
          break;
        case "ai.typing":
          setAiTyping(evt.payload.typing);
          clearTimeout(typingTimers.current.ai);
          if (evt.payload.typing) typingTimers.current.ai = setTimeout(() => setAiTyping(false), 30_000);
          break;
        case "agent.typing":
          if (evt.payload.userId === me.user.id) break;
          setAgentTyping(evt.payload.typing ? evt.payload.name : null);
          clearTimeout(typingTimers.current.agent);
          if (evt.payload.typing) typingTimers.current.agent = setTimeout(() => setAgentTyping(null), 8_000);
          break;
      }
    },
    {
      onResync: () => {
        void qc.invalidateQueries({ queryKey: messagesKey });
        void invalidate("getConversation", "listNotes");
      },
    },
  );

  /* ------------------------------ scrolling ------------------------------ */

  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  const atBottomRef = React.useRef(true);
  const [showJump, setShowJump] = React.useState(false);
  const prevHeightRef = React.useRef<number | null>(null);

  const ordered = React.useMemo(() => [...messages.items].sort(compareMessages), [messages.items]);
  const lastId = ordered[ordered.length - 1]?.id;

  const scrollToBottom = React.useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  // First load of a conversation: jump to the newest message.
  const initialised = React.useRef<string | null>(null);
  React.useLayoutEffect(() => {
    if (messages.isSuccess && initialised.current !== conversationId) {
      initialised.current = conversationId;
      atBottomRef.current = true;
      scrollToBottom();
    }
  }, [messages.isSuccess, conversationId, scrollToBottom]);

  // Keep pinned to bottom on new messages; keep position when older pages are prepended.
  React.useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (prevHeightRef.current !== null) {
      el.scrollTop += el.scrollHeight - prevHeightRef.current;
      prevHeightRef.current = null;
      return;
    }
    if (atBottomRef.current) scrollToBottom();
    else setShowJump(true);
  }, [lastId, ordered.length, aiTyping, scrollToBottom]);

  const loadOlder = React.useCallback(() => {
    const el = scrollRef.current;
    if (!el || !messages.hasNextPage || messages.isFetchingNextPage) return;
    prevHeightRef.current = el.scrollHeight;
    void messages.fetchNextPage().then((r) => {
      if (r.isError) prevHeightRef.current = null;
    });
  }, [messages]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    atBottomRef.current = distance < 80;
    if (atBottomRef.current) setShowJump(false);
    if (el.scrollTop < 120) loadOlder();
  }

  /* ------------------------------- render -------------------------------- */

  if (detail.isLoading) return <ThreadSkeleton />;
  if (detail.isError || !detail.data) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex h-14 items-center border-b border-line px-2 lg:hidden">
          <IconButton label={t("back")} icon={<ArrowLeft className="rtl:rotate-180" />} onClick={onBack} />
        </div>
        <ErrorState className="m-auto" error={detail.error} onRetry={() => void detail.refetch()} retrying={detail.isFetching} />
      </div>
    );
  }

  const c = detail.data;
  const onRetryMessage = async (m: Message) => {
    try {
      const updated = await retry.mutateAsync({ params: { conversationId, messageId: m.id } });
      updateMessages((d) => upsertInto(d, updated));
    } catch (error) {
      toastError(t("retryFailed"), error);
    }
  };

  return (
    <div className="flex h-full min-h-0 min-w-0">
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="flex min-h-16 shrink-0 items-center gap-2 border-b border-line bg-surface/80 px-2 py-2 backdrop-blur-sm sm:px-4">
          <IconButton className="lg:hidden" label={t("back")} icon={<ArrowLeft className="rtl:rotate-180" />} onClick={onBack} />
          <button type="button" onClick={onTogglePanel} className="flex min-w-0 flex-1 items-center gap-3 text-start xl:pointer-events-none">
            <Avatar name={c.contact.name} src={c.contact.avatarUrl} channel={c.channel} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-fg">{c.contact.name}</p>
              <p className="flex items-center gap-1.5 truncate text-xs text-fg-tertiary">
                <ChannelIcon channel={c.channel} size={12} />
                <span className="truncate">
                  {CHANNEL_LABEL[c.channel]} · {c.channelName}
                </span>
              </p>
            </div>
          </button>
          <div className="hidden items-center gap-2 md:flex">
            {c.window.lastCustomerMessageAt ? <CountdownBadge size="sm" expiresAt={c.window.expiresAt} onExpire={refreshDetail} /> : null}
            <TagPicker conversation={c} actions={actions} />
            <AssignMenu conversation={c} actions={actions} />
          </div>
          <div className="flex items-center gap-1.5">
            <div className="hidden sm:block">
              <AiModeButton conversation={c} actions={actions} />
            </div>
            <StatusMenu conversation={c} actions={actions} />
            <IconButton label={panelOpen ? t("hideDetails") : t("showDetails")} icon={<PanelRight />} onClick={onTogglePanel} variant={panelOpen ? "secondary" : "ghost"} />
          </div>
        </header>

        <ModeBanner conversation={c} actions={actions} />

        {/* Messages */}
        <div className="relative min-h-0 flex-1">
          <div
            ref={scrollRef}
            onScroll={onScroll}
            className="h-full overflow-y-auto overscroll-contain bg-canvas px-2 py-4 sm:px-6"
            role="log"
            aria-live="polite"
            aria-label={t("messagesLabel")}
          >
            {messages.isLoading ? (
              <MessagesSkeleton />
            ) : messages.isError ? (
              <ErrorState className="mt-10" error={messages.error} onRetry={() => void messages.refetch()} retrying={messages.isRefetching} />
            ) : ordered.length === 0 ? (
              <EmptyState size="sm" tone="neutral" icon={<MessagesSquare />} title={t("empty.title")} description={t("empty.description")} className="mt-10" />
            ) : (
              <div className="mx-auto flex max-w-3xl flex-col">
                {messages.hasNextPage ? (
                  <div className="flex justify-center py-2">
                    {messages.isFetchingNextPage ? (
                      <Spinner />
                    ) : (
                      <Button size="xs" variant="ghost" onClick={loadOlder}>
                        {t("loadOlder")}
                      </Button>
                    )}
                  </div>
                ) : (
                  <p className="py-3 text-center text-11 text-fg-tertiary">{t("startOfConversation", { date: fmt.date(c.createdAt, { withYear: true }) })}</p>
                )}
                {ordered.map((m, i) => {
                  const prev = ordered[i - 1];
                  const next = ordered[i + 1];
                  const newDay = !prev || dhakaDayKey(prev.sentAt) !== dhakaDayKey(m.sentAt);
                  const key = (x: Message | undefined) => (x ? `${x.senderType}:${x.sender?.id ?? ""}:${x.content.type === "event" ? x.id : ""}` : "");
                  const near = (a: Message | undefined, b: Message | undefined) =>
                    !!a && !!b && Math.abs(new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime()) < 5 * 60_000;
                  const groupStart = newDay || key(prev) !== key(m) || !near(prev, m);
                  const groupEnd = !next || key(next) !== key(m) || !near(m, next) || dhakaDayKey(next.sentAt) !== dhakaDayKey(m.sentAt);
                  return (
                    <React.Fragment key={m.id}>
                      {newDay ? (
                        <div className="sticky top-0 z-10 my-3 flex justify-center">
                          <span className="rounded-full border border-line bg-surface/90 px-3 py-1 text-11 font-medium text-fg-secondary shadow-xs backdrop-blur-sm">
                            {dayLabel(m.sentAt, fmt, t)}
                          </span>
                        </div>
                      ) : null}
                      <MessageBubble
                        message={m}
                        fmt={fmt}
                        groupStart={groupStart}
                        groupEnd={groupEnd}
                        contactName={c.contact.name}
                        contactAvatar={c.contact.avatarUrl}
                        onRetry={m.deliveryStatus === "failed" ? onRetryMessage : undefined}
                        retrying={retry.isPending && retry.variables?.params.messageId === m.id}
                        onImageOpen={setLightbox}
                      />
                    </React.Fragment>
                  );
                })}
                {aiTyping || agentTyping ? (
                  <div className="mt-3 flex justify-end px-1">
                    <span
                      className={cn(
                        "inline-flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs",
                        aiTyping ? "bg-ai-subtle text-ai-text" : "bg-muted text-fg-secondary",
                      )}
                    >
                      {aiTyping ? <Sparkles className="size-3.5" /> : null}
                      {aiTyping ? t("aiTyping") : t("agentTyping", { name: agentTyping ?? "" })}
                      <TypingDots />
                    </span>
                  </div>
                ) : null}
              </div>
            )}
          </div>
          {showJump ? (
            <button
              type="button"
              onClick={() => {
                scrollToBottom(true);
                setShowJump(false);
              }}
              className="absolute end-4 bottom-4 inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface-raised px-3 text-xs font-medium text-fg shadow-md hover:bg-hover"
            >
              <ArrowDown className="size-4" />
              {t("newMessages")}
            </button>
          ) : null}
        </div>

        {/* Mobile quick actions */}
        <div className="flex items-center gap-2 border-t border-line bg-surface px-3 py-2 sm:hidden">
          <AiModeButton conversation={c} actions={actions} size="xs" />
          {c.window.lastCustomerMessageAt ? <CountdownBadge size="sm" expiresAt={c.window.expiresAt} withTooltip={false} /> : null}
        </div>

        <Composer
          conversation={c}
          currentUser={{ id: me.user.id, name: me.user.name, image: me.user.image }}
          onOptimistic={(m) => {
            atBottomRef.current = true;
            updateMessages((d) => upsertInto(d, m));
          }}
          onSent={(m) => {
            updateMessages((d) => upsertInto(d, m));
            // The API takes over from AI automatically when an agent replies.
            if (c.aiMode === "ai") refreshDetail();
          }}
          onRejected={(clientMessageId) =>
            updateMessages((d) => (d ? { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.filter((x) => x.clientMessageId !== clientMessageId) })) } : d))
          }
          onNoteCreated={() => void invalidate("listNotes")}
        />
      </div>

      {renderPanel(c, actions)}

      <Dialog open={lightbox !== null} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent size="xl" className="bg-black/95 p-2">
          <DialogTitle className="sr-only">{t("imagePreview")}</DialogTitle>
          {lightbox ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={lightbox} alt={t("imagePreview")} className="mx-auto max-h-[80dvh] w-auto rounded-lg object-contain" />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function dayLabel(iso: string, fmt: ReturnType<typeof useFormat>, t: ReturnType<typeof useTranslations>): string {
  const key = dhakaDayKey(iso);
  if (key === dhakaDayKey(Date.now())) return t("today");
  if (key === dhakaDayKey(Date.now() - 86_400_000)) return t("yesterday");
  return `${fmt.weekday(iso)}, ${fmt.date(iso, { withYear: key.slice(0, 4) !== dhakaDayKey(Date.now()).slice(0, 4) })}`;
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden>
      {[0, 150, 300].map((d) => (
        <span key={d} className="size-1 animate-bounce rounded-full bg-current" style={{ animationDelay: `${d}ms` }} />
      ))}
    </span>
  );
}

/** Who is handling the conversation: AI (violet), needs human (warning), human (neutral), AI unavailable (info). */
function ModeBanner({ conversation: c, actions }: { conversation: ConversationDetail; actions: ConversationActions }) {
  const t = useTranslations("inbox.thread.banner");
  if (c.status === "closed") return null;

  if (c.aiPausedReason === "channel_disabled" || c.aiPausedReason === "workspace_disabled") {
    return (
      <div className="flex items-center gap-2.5 border-b border-line bg-info-subtle/60 px-4 py-2 text-13 text-info-text">
        <Power className="size-4 shrink-0" />
        <span className="min-w-0 flex-1">{t(c.aiPausedReason === "channel_disabled" ? "aiOffChannel" : "aiOffWorkspace")}</span>
      </div>
    );
  }

  if (c.aiMode === "ai") {
    return (
      <div className="flex items-center gap-2.5 border-b border-ai/15 bg-ai-subtle/60 px-4 py-2 text-13">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-ai text-white">
          <Bot className="size-3.5" />
        </span>
        <span className="min-w-0 flex-1 text-ai-text">
          <span className="font-medium">{t("aiHandling")}</span> <span className="hidden opacity-80 sm:inline">{t("aiHandlingHint")}</span>
        </span>
      </div>
    );
  }

  if (c.handoffReason) {
    return (
      <div className="flex flex-wrap items-center gap-2.5 border-b border-warning/20 bg-warning-subtle/70 px-4 py-2 text-13 text-warning-text">
        <Hand className="size-4 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="font-medium">{t("needsHuman")}</span> <span className="opacity-90">{c.handoffReason}</span>
        </span>
        <span className="hidden sm:block">
          <AiModeButton conversation={c} actions={actions} size="xs" />
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 border-b border-line bg-muted/60 px-4 py-2 text-13 text-fg-secondary">
      <Badge size="sm" tone="neutral">
        {t("humanBadge")}
      </Badge>
      <span className="min-w-0 flex-1">{c.aiPausedReason === "echo" ? t("pausedEcho") : t("humanHandling")}</span>
    </div>
  );
}

function MessagesSkeleton() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 py-4">
      {["w-3/5", "w-2/5", "w-3/4", "w-1/2", "w-1/3"].map((w, i) => (
        <div key={i} className={cn("flex", i % 2 ? "justify-end" : "justify-start")}>
          <Skeleton className={cn("h-12 rounded-2xl", w)} />
        </div>
      ))}
    </div>
  );
}

function ThreadSkeleton() {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-3 border-b border-line px-4">
        <Skeleton shape="circle" className="size-10" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3.5 w-36" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <div className="flex-1 bg-canvas px-6 py-6">
        <div className="mx-auto flex max-w-3xl flex-col gap-4">
          {["w-1/2", "w-1/3", "w-3/5", "w-2/5"].map((w, i) => (
            <div key={i} className={cn("flex", i % 2 ? "justify-end" : "justify-start")}>
              <Skeleton className={cn("h-12 rounded-2xl", w)} />
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-line p-4">
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    </div>
  );
}
