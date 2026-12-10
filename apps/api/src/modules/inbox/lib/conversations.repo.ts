import type { ConversationDetail, ConversationListItem, MessagingChannel, Tag } from "@ecom/contracts";
import {
  and,
  asc,
  channelConnections,
  contacts,
  conversations,
  conversationTags,
  desc,
  eq,
  inArray,
  sql,
  tags,
  users,
  type Tx,
} from "@ecom/db";
import type { SQL } from "drizzle-orm";
import { messagingWindow } from "./window-policy.js";

/**
 * Framework-free conversation reads shared by the inbox services, the realtime events they emit and
 * (via echo-pause) the worker. Every query filters by workspace_id explicitly; callers run inside
 * withWorkspace / TenantContext.run so RLS applies as well.
 */

/** Sort key of the inbox list (newest activity first). */
export const conversationSortExpr = sql`coalesce(${conversations.lastMessageAt}, ${conversations.createdAt})`;

const listColumns = {
  id: conversations.id,
  channel: conversations.channel,
  channelConnectionId: conversations.channelConnectionId,
  channelName: channelConnections.name,
  contactId: contacts.id,
  contactName: contacts.displayName,
  contactAvatarUrl: contacts.avatarUrl,
  contactPhone: contacts.phone,
  status: conversations.status,
  aiMode: conversations.aiMode,
  handoffReason: conversations.handoffReason,
  assigneeId: users.id,
  assigneeName: users.name,
  assigneeImage: users.image,
  lastMessagePreview: conversations.lastMessagePreview,
  lastMessageDirection: conversations.lastMessageDirection,
  lastMessageAt: conversations.lastMessageAt,
  lastCustomerMessageAt: conversations.lastCustomerMessageAt,
  unreadCount: conversations.unreadCount,
  sortKey: sql<string>`(${conversationSortExpr})::text`,
};

export type ConversationRow = {
  id: string;
  channel: string;
  channelConnectionId: string;
  channelName: string;
  contactId: string;
  contactName: string;
  contactAvatarUrl: string | null;
  contactPhone: string | null;
  status: ConversationListItem["status"];
  aiMode: ConversationListItem["aiMode"];
  handoffReason: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
  assigneeImage: string | null;
  lastMessagePreview: string | null;
  lastMessageDirection: ConversationListItem["lastMessageDirection"];
  lastMessageAt: Date | null;
  lastCustomerMessageAt: Date | null;
  unreadCount: number;
  sortKey: string;
};

export function iso(d: Date): string;
export function iso(d: Date | null): string | null;
export function iso(d: Date | null): string | null {
  return d ? d.toISOString() : null;
}

/** Base list query (joins contact, channel and assignee). */
export function selectConversationRows(tx: Tx, where: SQL, opts: { limit: number }): Promise<ConversationRow[]> {
  const q = tx
    .select(listColumns)
    .from(conversations)
    .innerJoin(contacts, eq(contacts.id, conversations.contactId))
    .innerJoin(channelConnections, eq(channelConnections.id, conversations.channelConnectionId))
    .leftJoin(users, eq(users.id, conversations.assigneeUserId))
    .where(where)
    .orderBy(desc(conversationSortExpr), desc(conversations.id))
    .limit(opts.limit);
  return q as Promise<ConversationRow[]>;
}

/** Tags per conversation id. */
export async function loadConversationTags(tx: Tx, workspaceId: string, conversationIds: string[]): Promise<Map<string, Tag[]>> {
  const out = new Map<string, Tag[]>();
  if (conversationIds.length === 0) return out;
  const rows = await tx
    .select({ conversationId: conversationTags.conversationId, id: tags.id, name: tags.name, color: tags.color, createdAt: tags.createdAt })
    .from(conversationTags)
    .innerJoin(tags, eq(tags.id, conversationTags.tagId))
    .where(and(eq(conversationTags.workspaceId, workspaceId), inArray(conversationTags.conversationId, conversationIds)))
    .orderBy(asc(tags.name));
  for (const r of rows) {
    const list = out.get(r.conversationId) ?? [];
    list.push({ id: r.id, name: r.name, color: r.color, createdAt: r.createdAt.toISOString() });
    out.set(r.conversationId, list);
  }
  return out;
}

export function toConversationListItem(row: ConversationRow, tagList: Tag[], now: Date = new Date()): ConversationListItem {
  return {
    id: row.id,
    channel: row.channel as MessagingChannel,
    channelConnectionId: row.channelConnectionId,
    channelName: row.channelName,
    contact: { id: row.contactId, name: row.contactName, avatarUrl: row.contactAvatarUrl, phone: row.contactPhone },
    status: row.status,
    aiMode: row.aiMode,
    handoffReason: row.handoffReason,
    assignee: row.assigneeId ? { id: row.assigneeId, name: row.assigneeName ?? "", image: row.assigneeImage } : null,
    tags: tagList,
    lastMessagePreview: row.lastMessagePreview,
    lastMessageDirection: row.lastMessageDirection,
    lastMessageAt: iso(row.lastMessageAt),
    unreadCount: row.unreadCount,
    window: messagingWindow(row.lastCustomerMessageAt, now),
  };
}

/** Rows -> list items (with tags). */
export async function hydrateConversationRows(tx: Tx, workspaceId: string, rows: ConversationRow[]): Promise<ConversationListItem[]> {
  const tagMap = await loadConversationTags(
    tx,
    workspaceId,
    rows.map((r) => r.id),
  );
  const now = new Date();
  return rows.map((r) => toConversationListItem(r, tagMap.get(r.id) ?? [], now));
}

/** Loads list items by id (order not guaranteed). */
export async function loadConversationItems(tx: Tx, workspaceId: string, ids: string[]): Promise<ConversationListItem[]> {
  if (ids.length === 0) return [];
  const rows = await selectConversationRows(
    tx,
    and(eq(conversations.workspaceId, workspaceId), inArray(conversations.id, ids)) ?? sql`false`,
    { limit: ids.length },
  );
  return hydrateConversationRows(tx, workspaceId, rows);
}

export async function loadConversationItem(tx: Tx, workspaceId: string, id: string): Promise<ConversationListItem | null> {
  const [item] = await loadConversationItems(tx, workspaceId, [id]);
  return item ?? null;
}

const PAUSE_REASONS = ["takeover", "handoff", "echo", "channel_disabled", "workspace_disabled"] as const;
type PauseReason = (typeof PAUSE_REASONS)[number];
function pauseReason(v: string | null): PauseReason | null {
  return v && (PAUSE_REASONS as readonly string[]).includes(v) ? (v as PauseReason) : null;
}

/** Orders that count towards "orders" and "total spent". */
export const COUNTED_ORDER_STATUSES = ["confirmed", "packed", "shipped", "delivered"] as const;

export async function loadConversationDetail(tx: Tx, workspaceId: string, id: string): Promise<ConversationDetail | null> {
  const item = await loadConversationItem(tx, workspaceId, id);
  if (!item) return null;
  const [extra] = await tx
    .select({
      handoffSummary: conversations.handoffSummary,
      aiPausedReason: conversations.aiPausedReason,
      createdAt: conversations.createdAt,
      closedAt: conversations.closedAt,
      contactEmail: contacts.email,
      contactAddress: contacts.address,
      contactDistrict: contacts.district,
      contactCreatedAt: contacts.createdAt,
      ordersCount: sql<number>`(select count(*)::int from orders o where o.workspace_id = ${workspaceId} and o.contact_id = ${contacts.id} and o.status in ('confirmed','packed','shipped','delivered'))`,
      totalSpentMinor: sql<number>`(select coalesce(sum(o.total_minor), 0)::bigint from orders o where o.workspace_id = ${workspaceId} and o.contact_id = ${contacts.id} and o.status in ('confirmed','packed','shipped','delivered'))`,
      externalUsername: sql<string | null>`(select ci.username from contact_identities ci where ci.id = ${conversations.contactIdentityId} and ci.workspace_id = ${workspaceId})`,
    })
    .from(conversations)
    .innerJoin(contacts, eq(contacts.id, conversations.contactId))
    .where(and(eq(conversations.workspaceId, workspaceId), eq(conversations.id, id)))
    .limit(1);
  if (!extra) return null;
  return {
    ...item,
    handoffSummary: extra.handoffSummary,
    aiPausedReason: pauseReason(extra.aiPausedReason),
    contactDetail: {
      id: item.contact.id,
      name: item.contact.name,
      avatarUrl: item.contact.avatarUrl,
      phone: item.contact.phone,
      email: extra.contactEmail,
      address: extra.contactAddress,
      district: extra.contactDistrict,
      externalUsername: extra.externalUsername,
      ordersCount: Number(extra.ordersCount),
      totalSpentMinor: Number(extra.totalSpentMinor),
      firstSeenAt: extra.contactCreatedAt.toISOString(),
    },
    createdAt: extra.createdAt.toISOString(),
    closedAt: iso(extra.closedAt),
  };
}

/** Raw conversation row, locked FOR UPDATE (use inside the write transaction). */
export async function lockConversation(tx: Tx, workspaceId: string, id: string) {
  const [row] = await tx
    .select()
    .from(conversations)
    .where(and(eq(conversations.workspaceId, workspaceId), eq(conversations.id, id)))
    .limit(1)
    .for("update");
  return row ?? null;
}

/** Another non-closed conversation of the same contact identity (blocks re-opening; unique conv_identity_open_uq). */
export async function findOtherOpenConversation(tx: Tx, workspaceId: string, contactIdentityId: string, exceptId: string): Promise<string | null> {
  const [row] = await tx
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      and(
        eq(conversations.workspaceId, workspaceId),
        eq(conversations.contactIdentityId, contactIdentityId),
        sql`${conversations.status} <> 'closed'`,
        sql`${conversations.id} <> ${exceptId}`,
      ),
    )
    .limit(1);
  return row?.id ?? null;
}
