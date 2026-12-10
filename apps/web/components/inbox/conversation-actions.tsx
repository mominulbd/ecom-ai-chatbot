"use client";

import { CreateTagBody, type ConversationDetail, type ConversationStatus, type Tag } from "@ecom/contracts";
import { Check, CheckCircle2, ChevronDown, Circle, Clock, Hand, Plus, Sparkles, Tags, UserMinus, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import { useApiMutation, useApiQuery, useInvalidate, useSetApiData } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

const TAG_COLORS = ["#4F46E5", "#0EA5E9", "#14B8A6", "#F59E0B", "#EC4899", "#8B5CF6", "#64748B", "#F97316"] as const;

/** Mutations that return the updated ConversationDetail; they refresh the thread cache and the list. */
export function useConversationActions(conversationId: string) {
  const setData = useSetApiData();
  const invalidate = useInvalidate();
  const toastError = useToastError();
  const t = useTranslations("inbox.actions");

  const onDone = React.useCallback(
    (detail: ConversationDetail) => {
      setData("getConversation", { params: { conversationId } }, () => detail);
      void invalidate("listConversations", "conversationCounts");
    },
    [conversationId, setData, invalidate],
  );

  const takeover = useApiMutation("takeover", { onSuccess: onDone, onError: (e) => toastError(t("takeoverFailed"), e) });
  const giveback = useApiMutation("giveback", { onSuccess: onDone, onError: (e) => toastError(t("givebackFailed"), e) });
  const assign = useApiMutation("assignConversation", { onSuccess: onDone, onError: (e) => toastError(t("assignFailed"), e) });
  const status = useApiMutation("updateConversationStatus", { onSuccess: onDone, onError: (e) => toastError(t("statusFailed"), e) });
  const tags = useApiMutation("setConversationTags", { onSuccess: onDone, onError: (e) => toastError(t("tagsFailed"), e) });

  const params = { conversationId };
  return {
    takeover: (assignToMe = true) => takeover.mutateAsync({ params, body: { assignToMe } }).then(() => toast.success(t("takenOver"))),
    giveback: (replyNow: boolean) => giveback.mutateAsync({ params, body: { replyNow } }).then(() => toast.success(t("givenBack"))),
    assign: (assigneeUserId: string | null) => assign.mutateAsync({ params, body: { assigneeUserId } }),
    setStatus: (s: ConversationStatus) => status.mutateAsync({ params, body: { status: s } }),
    setTags: (tagIds: string[]) => tags.mutateAsync({ params, body: { tagIds } }),
    pending: {
      takeover: takeover.isPending,
      giveback: giveback.isPending,
      assign: assign.isPending,
      status: status.isPending,
      tags: tags.isPending,
    },
  };
}

export type ConversationActions = ReturnType<typeof useConversationActions>;

/** Swallow (already toasted) mutation errors for fire-and-forget handlers. */
export function fire(p: Promise<unknown>) {
  p.catch(() => undefined);
}

/* --------------------------------- AI mode --------------------------------- */

/** Take over (pause AI) / give back to AI, with "reply now" option. */
export function AiModeButton({ conversation, actions, size = "sm" }: { conversation: ConversationDetail; actions: ConversationActions; size?: "xs" | "sm" }) {
  const t = useTranslations("inbox.actions");
  const [replyNow, setReplyNow] = React.useState(true);
  const aiUnavailable = conversation.aiPausedReason === "channel_disabled" || conversation.aiPausedReason === "workspace_disabled";

  if (conversation.aiMode === "ai") {
    return (
      <Button size={size} variant="secondary" leftIcon={<Hand />} loading={actions.pending.takeover} onClick={() => fire(actions.takeover(true))}>
        {t("takeover")}
      </Button>
    );
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size={size} variant="ai" leftIcon={<Sparkles />} rightIcon={<ChevronDown />} disabled={aiUnavailable} loading={actions.pending.giveback}>
          {t("giveback")}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-ai-subtle text-ai-text">
            <Sparkles className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-fg">{t("givebackTitle")}</p>
            <p className="mt-0.5 text-xs text-fg-secondary">{t("givebackDescription")}</p>
          </div>
        </div>
        <div className="mt-4 rounded-lg border border-line p-3">
          <Switch size="sm" tone="ai" checked={replyNow} onCheckedChange={setReplyNow} label={t("replyNow")} description={t("replyNowHint")} />
        </div>
        <Button className="mt-4" block variant="ai" leftIcon={<Sparkles />} loading={actions.pending.giveback} onClick={() => fire(actions.giveback(replyNow))}>
          {t("givebackConfirm")}
        </Button>
      </PopoverContent>
    </Popover>
  );
}

/* --------------------------------- Assign ---------------------------------- */

export function AssignMenu({ conversation, actions, trigger }: { conversation: ConversationDetail; actions: ConversationActions; trigger?: React.ReactNode }) {
  const t = useTranslations("inbox.actions");
  const { me, can } = useSession();
  // Agents may only assign to themselves or release their own conversation (server-enforced).
  const manager = can("owner", "admin");
  const members = useApiQuery("listMembers", undefined, { staleTime: 5 * 60_000, enabled: manager });
  const current = conversation.assignee;
  const canUnassign = current !== null && (manager || current.id === me.user.id);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {trigger ?? (
          <Button size="sm" variant="secondary" loading={actions.pending.assign} rightIcon={<ChevronDown />}>
            {current ? (
              <>
                <Avatar name={current.name} src={current.image} size="xs" />
                <span className="max-w-24 truncate">{current.id === me.user.id ? t("me") : current.name}</span>
              </>
            ) : (
              <>
                <UserRound />
                {t("unassigned")}
              </>
            )}
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>{t("assignTo")}</DropdownMenuLabel>
        {current?.id !== me.user.id ? (
          <DropdownMenuItem icon={<Avatar name={me.user.name} src={me.user.image} size="xs" />} onSelect={() => fire(actions.assign(me.user.id))}>
            {t("assignToMe")}
          </DropdownMenuItem>
        ) : null}
        {manager ? <DropdownMenuSeparator /> : null}
        {!manager ? null : members.isLoading ? (
          <div className="flex flex-col gap-2 p-2">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-3/4" />
          </div>
        ) : members.isError ? (
          <p className="px-2 py-2 text-xs text-danger-text">{t("membersFailed")}</p>
        ) : (
          (members.data?.items ?? []).map((m) => (
            <DropdownMenuItem
              key={m.id}
              icon={<Avatar name={m.name} src={m.image} size="xs" status={m.availability} />}
              onSelect={() => fire(actions.assign(m.userId))}
              shortcut={current?.id === m.userId ? "✓" : undefined}
            >
              {m.name}
            </DropdownMenuItem>
          ))
        )}
        {canUnassign ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem icon={<UserMinus className="size-4" />} onSelect={() => fire(actions.assign(null))}>
              {t("unassign")}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* --------------------------------- Status ---------------------------------- */

const STATUS_ICON: Record<ConversationStatus, React.ReactNode> = {
  open: <Circle className="size-4 text-brand-text" />,
  pending: <Clock className="size-4 text-warning-text" />,
  closed: <CheckCircle2 className="size-4 text-success-text" />,
};

export function StatusMenu({ conversation, actions }: { conversation: ConversationDetail; actions: ConversationActions }) {
  const t = useTranslations("inbox.actions");
  const closed = conversation.status === "closed";
  return (
    <div className="inline-flex items-center">
      <Button
        size="sm"
        variant={closed ? "secondary" : "primary"}
        className="rounded-e-none"
        leftIcon={closed ? <Circle /> : <Check />}
        loading={actions.pending.status}
        onClick={() => fire(actions.setStatus(closed ? "open" : "closed"))}
      >
        {closed ? t("reopen") : t("resolve")}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant={closed ? "secondary" : "primary"} className="rounded-s-none border-s border-s-white/20 px-2" aria-label={t("statusMenu")}>
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel>{t("setStatus")}</DropdownMenuLabel>
          {(["open", "pending", "closed"] as const).map((s) => (
            <DropdownMenuItem key={s} icon={STATUS_ICON[s]} onSelect={() => fire(actions.setStatus(s))} shortcut={conversation.status === s ? "✓" : undefined}>
              {t(`status.${s}`)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/* ---------------------------------- Tags ----------------------------------- */

export function TagChip({ tag, onRemove, removeLabel }: { tag: Tag; onRemove?: () => void; removeLabel?: string }) {
  return (
    <span className="inline-flex h-6 max-w-40 items-center gap-1.5 rounded-full border border-line bg-surface ps-2 pe-2 text-xs text-fg-secondary">
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: tag.color }} />
      <span className="truncate">{tag.name}</span>
      {onRemove ? (
        <button type="button" onClick={onRemove} aria-label={removeLabel} className="-me-1 rounded-full p-0.5 text-fg-tertiary hover:bg-hover hover:text-fg">
          <svg viewBox="0 0 12 12" className="size-2.5" aria-hidden>
            <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      ) : null}
    </span>
  );
}

/** Searchable tag picker with inline "create tag". Replaces the conversation's tag set. */
export function TagPicker({ conversation, actions, trigger }: { conversation: ConversationDetail; actions: ConversationActions; trigger?: React.ReactNode }) {
  const t = useTranslations("inbox.actions.tags");
  const toastError = useToastError();
  const invalidate = useInvalidate();
  const tagsQuery = useApiQuery("listTags", undefined, { staleTime: 5 * 60_000 });
  const createTag = useApiMutation("createTag");
  const [q, setQ] = React.useState("");
  const selected = new Set(conversation.tags.map((x) => x.id));
  const all = tagsQuery.data?.items ?? [];
  const term = q.trim().toLowerCase();
  const visible = term ? all.filter((x) => x.name.toLowerCase().includes(term)) : all;
  const exact = all.some((x) => x.name.toLowerCase() === term);

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    fire(actions.setTags([...next].slice(0, 20)));
  }

  async function create() {
    const parsed = CreateTagBody.safeParse({ name: q, color: TAG_COLORS[all.length % TAG_COLORS.length] });
    if (!parsed.success) return;
    try {
      const tag = await createTag.mutateAsync({ body: parsed.data });
      setQ("");
      void invalidate("listTags");
      fire(actions.setTags([...selected, tag.id].slice(0, 20)));
    } catch (error) {
      toastError(t("createFailed"), error);
    }
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        {trigger ?? (
          <Button size="sm" variant="ghost" leftIcon={<Tags />}>
            {t("label")}
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        <form
          className="border-b border-line p-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (term && !exact) void create();
          }}
        >
          <Input size="sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} maxLength={40} autoFocus />
        </form>
        <div className="max-h-64 overflow-y-auto p-1">
          {tagsQuery.isLoading ? (
            <div className="flex flex-col gap-2 p-2">
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-2/3" />
            </div>
          ) : tagsQuery.isError ? (
            <p className="p-3 text-xs text-danger-text">{t("loadFailed")}</p>
          ) : visible.length === 0 && !term ? (
            <p className="p-3 text-xs text-fg-tertiary">{t("empty")}</p>
          ) : (
            visible.map((tag) => {
              const on = selected.has(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggle(tag.id)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-13 text-fg hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
                >
                  <span className={cn("flex size-4 items-center justify-center rounded border", on ? "border-brand bg-brand text-white" : "border-line-strong")}>
                    {on ? <Check className="size-3" /> : null}
                  </span>
                  <span className="size-2 rounded-full" style={{ backgroundColor: tag.color }} />
                  <span className="truncate">{tag.name}</span>
                </button>
              );
            })
          )}
          {term && !exact ? (
            <button
              type="button"
              onClick={() => void create()}
              disabled={createTag.isPending}
              className="mt-1 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start text-13 font-medium text-brand-text hover:bg-hover disabled:opacity-50"
            >
              <Plus className="size-4" />
              <span className="truncate">{t("create", { name: q.trim() })}</span>
            </button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
