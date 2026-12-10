"use client";

import type { ConversationListItem, Message, OrderStatus } from "@ecom/contracts";
import * as React from "react";
import type { BadgeTone } from "@/components/ui/badge";

/** Badge tone per order status (semantic colors only: success/danger for outcomes). */
export const ORDER_STATUS_TONE: Record<OrderStatus, BadgeTone> = {
  draft: "neutral",
  confirmed: "brand",
  packed: "info",
  shipped: "info",
  delivered: "success",
  cancelled: "danger",
  returned: "warning",
};

/** Re-render every `intervalMs` (waiting timers, relative times). */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** The customer has written last and nobody answered yet (open/pending only). */
export function waitingSince(c: Pick<ConversationListItem, "status" | "lastMessageDirection" | "lastMessageAt">): string | null {
  if (c.status === "closed") return null;
  if (c.lastMessageDirection !== "inbound" || !c.lastMessageAt) return null;
  return c.lastMessageAt;
}

/** Waiting longer than this is highlighted (human SLA hint). */
export const WAITING_WARN_MS = 15 * 60_000;

/** AI handed the conversation to a human and it is not closed. */
export function needsHuman(c: Pick<ConversationListItem, "aiMode" | "handoffReason" | "status">): boolean {
  return c.aiMode === "human" && c.handoffReason !== null && c.status !== "closed";
}

/** Sort key for messages: provider time, then creation time, then id (UUIDv7 is time ordered). */
export function compareMessages(a: Message, b: Message): number {
  const t = new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime();
  if (t !== 0) return t;
  const c = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  if (c !== 0) return c;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Same Asia/Dhaka calendar day. */
export function dhakaDayKey(d: string | number | Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date(d));
}

/** Meta allows one private reply per comment, within 7 days of the comment. */
export const PRIVATE_REPLY_WINDOW_MS = 7 * 24 * 3_600_000;

export function newClientId(): string {
  return crypto.randomUUID();
}

/** Bytes as "1.2 MB" (Latin technical value; digits localized by caller if needed). */
export function formatBytes(bytes: number | null | undefined): string | null {
  if (bytes == null) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** "m:ss" for audio durations. */
export function formatClock(sec: number | null | undefined): string {
  const s = Math.max(0, Math.round(sec ?? 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
