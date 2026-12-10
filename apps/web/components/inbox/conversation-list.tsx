"use client";

import type { ConversationCounts, ConversationFilter, ConversationListItem, ConversationStatus, MessagingChannel } from "@ecom/contracts";
import { Bot, CheckCheck, Filter, Hand, Inbox, MailOpen, SearchX, Sparkles, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ChannelIcon, CHANNEL_LABEL } from "@/components/ui/channel-icon";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { IconButton } from "@/components/ui/icon-button";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip } from "@/components/ui/tooltip";
import { useFormat, type Formatter } from "@/hooks/use-format";
import { cn } from "@/lib/utils";
import { needsHuman, useNow, waitingSince, WAITING_WARN_MS } from "./inbox-utils";

export interface ListFilters {
  filter: ConversationFilter;
  status: ConversationStatus;
  channel: MessagingChannel | null;
  unread: boolean;
  q: string;
}

export const DEFAULT_LIST_FILTERS: ListFilters = { filter: "all", status: "open", channel: null, unread: false, q: "" };

const FILTERS: ConversationFilter[] = ["all", "mine", "unassigned", "waiting", "ai", "human"];
const CHANNELS: MessagingChannel[] = ["messenger", "instagram", "whatsapp"];
const STATUSES: ConversationStatus[] = ["open", "pending", "closed"];

function filterCount(counts: ConversationCounts | undefined, f: ConversationFilter): number | null {
  if (!counts) return null;
  switch (f) {
    case "mine":
      return counts.mine;
    case "unassigned":
      return counts.unassigned;
    case "waiting":
      return counts.waitingOnHuman;
    default:
      return null;
  }
}

export function ConversationList({
  filters,
  onFiltersChange,
  counts,
  items,
  selectedId,
  onSelect,
  isLoading,
  isError,
  error,
  onRetry,
  retrying,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: {
  filters: ListFilters;
  onFiltersChange: (next: ListFilters) => void;
  counts: ConversationCounts | undefined;
  items: ConversationListItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  retrying: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
}) {
  const t = useTranslations("inbox.list");
  const fmt = useFormat();
  const now = useNow(30_000);
  const sentinel = React.useRef<HTMLDivElement | null>(null);
  const listRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !isFetchingNextPage) fetchNextPage();
      },
      { root: listRef.current, rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  // j/k keyboard navigation through the list (ignored while typing).
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== "j" && e.key !== "k") return;
      if (items.length === 0) return;
      const idx = selectedId ? items.findIndex((c) => c.id === selectedId) : -1;
      const next = e.key === "j" ? Math.min(items.length - 1, idx + 1) : Math.max(0, idx - 1);
      const target = items[next];
      if (target && target.id !== selectedId) {
        e.preventDefault();
        onSelect(target.id);
        document.getElementById(`conv-${target.id}`)?.scrollIntoView({ block: "nearest" });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items, selectedId, onSelect]);

  const set = (patch: Partial<ListFilters>) => onFiltersChange({ ...filters, ...patch });
  const activeExtra = (filters.channel ? 1 : 0) + (filters.unread ? 1 : 0) + (filters.status !== "open" ? 1 : 0);
  const filtered = filters.q !== "" || filters.filter !== "all" || activeExtra > 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-line px-4 pt-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h1 className="text-lg font-semibold tracking-tight text-fg">{t("title")}</h1>
            {counts ? (
              <span className="text-13 text-fg-tertiary tabular">{t("openCount", { count: fmt.number(counts.open) })}</span>
            ) : null}
          </div>
          <DropdownMenu>
            <span className="relative inline-flex">
              <Tooltip content={t("moreFilters")} side="bottom">
                <DropdownMenuTrigger asChild>
                  <IconButton label={t("moreFilters")} icon={<Filter />} size="sm" tooltip={false} variant={activeExtra ? "secondary" : "ghost"} />
                </DropdownMenuTrigger>
              </Tooltip>
              {activeExtra ? (
                <span className="pointer-events-none absolute -end-1 -top-1 min-w-4 rounded-full bg-brand px-1 text-center text-[10px] font-semibold leading-4 text-white">
                  {fmt.digits(activeExtra)}
                </span>
              ) : null}
            </span>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>{t("statusLabel")}</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={filters.status} onValueChange={(v) => set({ status: v as ConversationStatus })}>
                {STATUSES.map((s) => (
                  <DropdownMenuRadioItem key={s} value={s}>
                    <span className="flex-1">{t(`status.${s}`)}</span>
                    {counts ? <span className="text-11 text-fg-tertiary tabular">{fmt.number(counts[s])}</span> : null}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{t("channelLabel")}</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={filters.channel ?? "any"} onValueChange={(v) => set({ channel: v === "any" ? null : (v as MessagingChannel) })}>
                <DropdownMenuRadioItem value="any">{t("allChannels")}</DropdownMenuRadioItem>
                {CHANNELS.map((c) => (
                  <DropdownMenuRadioItem key={c} value={c}>
                    <ChannelIcon channel={c} size={14} />
                    <span className="ms-2">{CHANNEL_LABEL[c]}</span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuCheckboxItem checked={filters.unread} onCheckedChange={(v) => set({ unread: v === true })}>
                {t("unreadOnly")}
              </DropdownMenuCheckboxItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <SearchInput
          size="sm"
          defaultValue={filters.q}
          onDebouncedChange={(q) => set({ q: q.trim() })}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
          shortcut="/"
        />

        <div className="-mx-1 flex flex-wrap gap-1.5 px-1" role="tablist" aria-label={t("viewsLabel")}>
          {FILTERS.map((f) => {
            const active = filters.filter === f;
            const n = filterCount(counts, f);
            return (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => set({ filter: f })}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors focus-visible:shadow-focus focus-visible:outline-none",
                  active
                    ? f === "ai"
                      ? "border-transparent bg-ai-subtle text-ai-text"
                      : f === "waiting"
                        ? "border-transparent bg-warning-subtle text-warning-text"
                        : "border-transparent bg-brand-subtle text-brand-text"
                    : "border-line bg-surface text-fg-secondary hover:bg-hover hover:text-fg",
                )}
              >
                {f === "ai" ? <Sparkles className="size-3" /> : f === "waiting" ? <Hand className="size-3" /> : null}
                {t(`filters.${f}`)}
                {n ? <span className="tabular opacity-80">{fmt.number(n)}</span> : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Rows */}
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain" aria-busy={isLoading}>
        {isLoading ? (
          <ListSkeleton />
        ) : isError ? (
          <ErrorState size="sm" error={error} onRetry={onRetry} retrying={retrying} className="mt-6" />
        ) : items.length === 0 ? (
          filtered ? (
            <EmptyState
              size="sm"
              tone="neutral"
              icon={<SearchX />}
              title={t("noResults.title")}
              description={t("noResults.description")}
              actions={
                <button type="button" className="text-13 font-medium text-fg-link hover:underline" onClick={() => onFiltersChange(DEFAULT_LIST_FILTERS)}>
                  {t("noResults.reset")}
                </button>
              }
              className="mt-6"
            />
          ) : (
            <EmptyState size="sm" icon={<CheckCheck />} title={t("empty.title")} description={t("empty.description")} className="mt-6" />
          )
        ) : (
          <ul className="flex flex-col py-1" role="listbox" aria-label={t("title")}>
            {items.map((c) => (
              <li key={c.id}>
                <ConversationRow c={c} fmt={fmt} now={now} selected={c.id === selectedId} onSelect={onSelect} />
              </li>
            ))}
          </ul>
        )}
        {hasNextPage ? (
          <div ref={sentinel} className="flex h-12 items-center justify-center">
            {isFetchingNextPage ? <Spinner /> : null}
          </div>
        ) : items.length > 0 && !isLoading ? (
          <p className="flex items-center justify-center gap-1.5 py-4 text-11 text-fg-tertiary">
            <Inbox className="size-3" />
            {t("endOfList")}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-1 p-2">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-lg px-2 py-2.5">
          <Skeleton shape="circle" className="size-10" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="flex justify-between">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-3 w-8" />
            </div>
            <Skeleton className="h-3 w-4/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

const ConversationRow = React.memo(function ConversationRow({
  c,
  fmt,
  now,
  selected,
  onSelect,
}: {
  c: ConversationListItem;
  fmt: Formatter;
  now: number;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const t = useTranslations("inbox.list.row");
  const unread = c.unreadCount > 0;
  const handoff = needsHuman(c);
  const since = waitingSince(c);
  const waitedMs = since ? now - new Date(since).getTime() : 0;
  const waitingLong = since !== null && c.aiMode === "human" && waitedMs > WAITING_WARN_MS;

  return (
    <button
      id={`conv-${c.id}`}
      type="button"
      role="option"
      aria-selected={selected}
      onClick={() => onSelect(c.id)}
      className={cn(
        "group relative flex w-full items-start gap-3 px-4 py-3 text-start transition-colors focus-visible:outline-none focus-visible:bg-hover",
        selected ? "bg-brand-subtle/70" : "hover:bg-hover",
      )}
    >
      {selected ? <span className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-brand" aria-hidden /> : null}
      <Avatar name={c.contact.name} src={c.contact.avatarUrl} channel={c.channel} size="md" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-2">
          <span className={cn("truncate text-sm", unread ? "font-semibold text-fg" : "font-medium text-fg")}>{c.contact.name}</span>
          <span className={cn("ms-auto shrink-0 text-11 tabular", unread ? "font-semibold text-brand-text" : "text-fg-tertiary")}>
            {c.lastMessageAt ? fmt.relativeShort(c.lastMessageAt, new Date(now)) : ""}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <p className={cn("line-clamp-1 min-w-0 flex-1 text-13", unread ? "text-fg-secondary" : "text-fg-tertiary")}>
            {c.lastMessageDirection === "outbound" ? <span className="text-fg-tertiary">{t("you")} </span> : null}
            {c.lastMessagePreview ?? <span className="italic">{t("noPreview")}</span>}
          </p>
          {unread ? (
            <span className="min-w-5 shrink-0 rounded-full bg-brand px-1.5 text-center text-[11px] font-semibold leading-5 text-white tabular">
              {fmt.digits(c.unreadCount > 99 ? "99+" : c.unreadCount)}
            </span>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {handoff ? (
            <Badge tone="warning" size="sm" icon={<Hand />}>
              {t("needsHuman")}
            </Badge>
          ) : c.aiMode === "ai" ? (
            <Badge tone="ai" size="sm" icon={<Bot />}>
              {t("ai")}
            </Badge>
          ) : (
            <Badge tone="neutral" size="sm" icon={<UserRound />}>
              {t("human")}
            </Badge>
          )}
          {since && c.status !== "closed" ? (
            <Tooltip content={t("waitingHint")}>
              <span
                className={cn(
                  "inline-flex h-5 items-center gap-1 rounded-full px-1.5 text-11 font-medium tabular",
                  waitingLong ? "bg-danger-subtle text-danger-text" : "text-fg-tertiary",
                )}
              >
                <MailOpen className="size-3" />
                {t("waiting", { time: fmt.duration(waitedMs) })}
              </span>
            </Tooltip>
          ) : null}
          {c.tags.slice(0, 2).map((tag) => (
            <span key={tag.id} className="inline-flex h-5 max-w-24 items-center gap-1 rounded-full border border-line px-1.5 text-11 text-fg-secondary">
              <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: tag.color }} />
              <span className="truncate">{tag.name}</span>
            </span>
          ))}
          {c.tags.length > 2 ? <span className="text-11 text-fg-tertiary">+{fmt.digits(c.tags.length - 2)}</span> : null}
          {c.assignee ? (
            <span className="ms-auto">
              <Tooltip content={t("assignedTo", { name: c.assignee.name })}>
                <span>
                  <Avatar name={c.assignee.name} src={c.assignee.image} size="xs" />
                </span>
              </Tooltip>
            </span>
          ) : null}
        </div>
      </div>
    </button>
  );
});
