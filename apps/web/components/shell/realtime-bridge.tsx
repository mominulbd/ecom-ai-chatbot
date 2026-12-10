"use client";

import { InboxEvent, RT_CHANNELS, UserEvent } from "@ecom/contracts";
import { useRouter } from "next/navigation";
import * as React from "react";
import { useInvalidate } from "@/lib/query";
import { useRealtimeChannel } from "@/lib/realtime";
import { useSession } from "@/lib/session";

export interface AppNotification {
  id: string;
  kind: "assigned" | "handoff" | "channel_broken" | "order_created" | "invite_accepted";
  titleKey: string;
  params: Record<string, string>;
  href: string | null;
  at: string;
  read: boolean;
}

interface NotificationsValue {
  items: AppNotification[];
  unread: number;
  markAllRead: () => void;
  markRead: (id: string) => void;
}

const NotificationsContext = React.createContext<NotificationsValue>({ items: [], unread: 0, markAllRead: () => {}, markRead: () => {} });

export function useNotifications(): NotificationsValue {
  return React.useContext(NotificationsContext);
}

const MAX_ITEMS = 30;

/**
 * Wires workspace/user realtime channels into React Query (invalidation) and the notification bell.
 * Feature pages subscribe to their own channels (e.g. conv:{id}) with `useRealtimeChannel`.
 */
export function RealtimeBridge({ children }: { children: React.ReactNode }) {
  const { me, workspaceId } = useSession();
  const invalidate = useInvalidate();
  const router = useRouter();
  const [items, setItems] = React.useState<AppNotification[]>([]);

  // Coalesce bursts of events into one invalidation per endpoint.
  const pending = React.useRef(new Set<Parameters<typeof invalidate>[0]>());
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const schedule = React.useCallback(
    (...keys: Parameters<typeof invalidate>) => {
      for (const k of keys) pending.current.add(k);
      if (timer.current) return;
      timer.current = setTimeout(() => {
        const list = [...pending.current];
        pending.current.clear();
        timer.current = null;
        void invalidate(...list);
      }, 400);
    },
    [invalidate],
  );
  React.useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const push = React.useCallback((n: Omit<AppNotification, "read">) => {
    setItems((prev) => (prev.some((p) => p.id === n.id) ? prev : [{ ...n, read: false }, ...prev].slice(0, MAX_ITEMS)));
  }, []);

  useRealtimeChannel(
    workspaceId ? RT_CHANNELS.inbox(workspaceId) : null,
    InboxEvent,
    (evt) => {
      switch (evt.type) {
        case "conversation.upserted":
        case "conversation.removed":
        case "counts.changed":
          schedule("conversationCounts", "listConversations", "homeKpis");
          break;
        case "order.upserted":
          schedule("homeKpis", "listOrders");
          break;
        case "comment.upserted":
          schedule("listComments", "listCommentPosts");
          break;
        case "channel.health_changed":
          schedule("listChannels", "homeSetup");
          break;
        case "handoff.requested":
          schedule("conversationCounts", "homeKpis");
          push({
            id: `handoff:${evt.payload.conversationId}:${evt.at}`,
            kind: "handoff",
            titleKey: "notifications.handoff",
            params: { name: evt.payload.contactName },
            href: `/inbox?c=${evt.payload.conversationId}`,
            at: evt.at,
          });
          break;
      }
    },
    { onResync: () => schedule("conversationCounts", "listConversations", "homeKpis") },
  );

  useRealtimeChannel(RT_CHANNELS.user(me.user.id), UserEvent, (evt) => {
    switch (evt.type) {
      case "notification":
        push({ ...evt.payload, at: evt.at });
        break;
      case "membership.changed":
        void invalidate("me");
        router.refresh();
        break;
      case "session.revoked":
        window.location.assign("/login?expired=1");
        break;
    }
  });

  const value = React.useMemo<NotificationsValue>(
    () => ({
      items,
      unread: items.filter((i) => !i.read).length,
      markAllRead: () => setItems((prev) => prev.map((i) => ({ ...i, read: true }))),
      markRead: (id) => setItems((prev) => prev.map((i) => (i.id === id ? { ...i, read: true } : i))),
    }),
    [items],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}
