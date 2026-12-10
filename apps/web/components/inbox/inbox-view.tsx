"use client";

import { InboxEvent, RT_CHANNELS, type ConversationListItem, type EndpointQuery } from "@ecom/contracts";
import { Cable, Keyboard, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { buttonVariants } from "@/components/ui/button-variants";
import { EmptyState } from "@/components/ui/empty-state";
import { Kbd } from "@/components/ui/kbd";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useFormat } from "@/hooks/use-format";
import { useApiQuery } from "@/lib/query";
import { useRealtimeChannel } from "@/lib/realtime";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { ContactPanel } from "./contact-panel";
import { ConversationList, DEFAULT_LIST_FILTERS, type ListFilters } from "./conversation-list";
import { ThreadView } from "./thread-view";
import { useApiInfinite, useUpdateInfinite } from "./use-infinite-api";

const PANEL_KEY = "inbox:panel";
const FILTERS_KEY = "inbox:filters";

function toQuery(f: ListFilters): Omit<NonNullable<EndpointQuery<"listConversations">>, "cursor"> {
  return {
    limit: 30,
    filter: f.filter,
    status: f.status,
    ...(f.channel ? { channel: f.channel } : {}),
    ...(f.unread ? { unread: "true" } : {}),
    ...(f.q ? { q: f.q } : {}),
  };
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = React.useState(false);
  React.useEffect(() => {
    const mql = window.matchMedia(query);
    const on = () => setMatches(mql.matches);
    on();
    mql.addEventListener("change", on);
    return () => mql.removeEventListener("change", on);
  }, [query]);
  return matches;
}

export function InboxView() {
  const t = useTranslations("inbox");
  const fmt = useFormat();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("c");
  const { workspaceId } = useSession();
  const isXl = useMediaQuery("(min-width: 1280px)");

  const [filters, setFilters] = React.useState<ListFilters>(DEFAULT_LIST_FILTERS);
  const [panelOpen, setPanelOpen] = React.useState(true);
  const [sheetOpen, setSheetOpen] = React.useState(false);

  // Restore UI preferences (per browser tab session for filters, persistent for the panel).
  React.useEffect(() => {
    try {
      const saved = sessionStorage.getItem(FILTERS_KEY);
      if (saved) setFilters({ ...DEFAULT_LIST_FILTERS, ...(JSON.parse(saved) as Partial<ListFilters>), q: "" });
      setPanelOpen(localStorage.getItem(PANEL_KEY) !== "closed");
    } catch {
      /* storage unavailable */
    }
  }, []);
  const changeFilters = React.useCallback((next: ListFilters) => {
    setFilters(next);
    try {
      const { q: _q, ...rest } = next;
      sessionStorage.setItem(FILTERS_KEY, JSON.stringify(rest));
    } catch {
      /* ignore */
    }
  }, []);

  const counts = useApiQuery("conversationCounts", undefined, { enabled: Boolean(workspaceId) });
  const query = React.useMemo(() => toQuery(filters), [filters]);
  const list = useApiInfinite("listConversations", { query }, { enabled: Boolean(workspaceId) });
  const updateInfinite = useUpdateInfinite();

  // Patch rows immediately from realtime; the shell's RealtimeBridge also refetches the list shortly after.
  useRealtimeChannel(workspaceId ? RT_CHANNELS.inbox(workspaceId) : null, InboxEvent, (evt) => {
    if (evt.type === "conversation.upserted") {
      updateInfinite<ConversationListItem>(list.queryKey, (items) => items.map((c) => (c.id === evt.payload.id ? evt.payload : c)));
    } else if (evt.type === "conversation.removed") {
      updateInfinite<ConversationListItem>(list.queryKey, (items) => items.filter((c) => c.id !== evt.payload.conversationId));
    }
  });

  const select = React.useCallback(
    (id: string | null) => {
      const sp = new URLSearchParams(searchParams.toString());
      if (id) sp.set("c", id);
      else sp.delete("c");
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  // Desktop: auto-open the first conversation so the thread pane is never blank on load.
  const isLg = useMediaQuery("(min-width: 1024px)");
  React.useEffect(() => {
    if (!isLg || selectedId || list.isLoading) return;
    const first = list.items[0];
    if (first) select(first.id);
  }, [isLg, selectedId, list.isLoading, list.items, select]);

  const togglePanel = React.useCallback(() => {
    if (isXl) {
      setPanelOpen((open) => {
        const next = !open;
        try {
          localStorage.setItem(PANEL_KEY, next ? "open" : "closed");
        } catch {
          /* ignore */
        }
        return next;
      });
    } else {
      setSheetOpen((o) => !o);
    }
  }, [isXl]);

  React.useEffect(() => setSheetOpen(false), [selectedId]);

  const noChannelsYet =
    counts.data !== undefined && counts.data.open + counts.data.pending + counts.data.closed === 0 && !list.isLoading && list.items.length === 0;

  return (
    <div className="flex h-[calc(100dvh-9rem)] min-h-[480px] overflow-hidden border-line bg-surface lg:h-[calc(100dvh-4rem)]">
      {/* List pane */}
      <aside
        className={cn(
          "w-full shrink-0 flex-col border-e border-line bg-surface lg:flex lg:w-[340px] 2xl:w-[380px]",
          selectedId ? "hidden" : "flex",
        )}
        aria-label={t("list.title")}
      >
        <ConversationList
          filters={filters}
          onFiltersChange={changeFilters}
          counts={counts.data}
          items={list.items}
          selectedId={selectedId}
          onSelect={select}
          isLoading={list.isLoading}
          isError={list.isError}
          error={list.error}
          onRetry={() => void list.refetch()}
          retrying={list.isRefetching}
          hasNextPage={list.hasNextPage}
          isFetchingNextPage={list.isFetchingNextPage}
          fetchNextPage={() => void list.fetchNextPage()}
        />
      </aside>

      {/* Thread pane */}
      <section className={cn("min-w-0 flex-1 flex-col", selectedId ? "flex" : "hidden lg:flex")}>
        {selectedId ? (
          <ThreadView
            key={selectedId}
            conversationId={selectedId}
            onBack={() => select(null)}
            panelOpen={isXl ? panelOpen : sheetOpen}
            onTogglePanel={togglePanel}
            renderPanel={(conversation, actions) =>
              isXl ? (
                panelOpen ? (
                  <aside className="w-[340px] shrink-0 overflow-y-auto border-s border-line bg-surface" aria-label={t("panel.title")}>
                    <ContactPanel conversation={conversation} actions={actions} />
                  </aside>
                ) : null
              ) : (
                <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
                  <SheetContent side="right" width="md" className="overflow-y-auto p-0">
                    <SheetTitle className="sr-only">{t("panel.title")}</SheetTitle>
                    <ContactPanel conversation={conversation} actions={actions} />
                  </SheetContent>
                </Sheet>
              )
            }
          />
        ) : noChannelsYet ? (
          <EmptyState
            className="m-auto max-w-md"
            size="lg"
            icon={<Cable />}
            title={t("noChannels.title")}
            description={t("noChannels.description")}
            actions={
              <Link href="/channels" className={buttonVariants({ size: "md" })}>
                {t("noChannels.cta")}
              </Link>
            }
          />
        ) : (
          <EmptyState
            className="m-auto max-w-md"
            size="lg"
            icon={<MessagesSquare />}
            title={t("noSelection.title")}
            description={
              counts.data
                ? t("noSelection.description", { open: fmt.number(counts.data.open), waiting: fmt.number(counts.data.waitingOnHuman) })
                : t("noSelection.descriptionShort")
            }
            footer={
              <span className="inline-flex items-center gap-1.5 text-xs text-fg-tertiary">
                <Keyboard className="size-3.5" />
                <Kbd>J</Kbd>/<Kbd>K</Kbd> {t("noSelection.navigate")} · <Kbd>/</Kbd> {t("noSelection.search")}
              </span>
            }
          />
        )}
      </section>
    </div>
  );
}
