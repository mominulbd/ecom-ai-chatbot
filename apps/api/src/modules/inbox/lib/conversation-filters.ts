import type { AiMode, ConversationListQuery, ConversationStatus, MessagingChannel } from "@ecom/contracts";
import type { SQL } from "drizzle-orm";
import { and, contacts, conversations, conversationTags, eq, gt, ilike, isNull, or, sql } from "@ecom/db";
import { searchPatterns, type SearchPatterns } from "./search.js";

/**
 * Normalized conversation filter: the quick filter tab (`filter`) and the explicit dropdown filters
 * (assigneeId, aiMode, ...) are merged into one spec. Contradictory combinations (e.g. "mine" + someone
 * else as assignee) set `impossible`, so the service returns an empty page without querying.
 */
export interface ConversationFilterSpec {
  status?: ConversationStatus;
  channel?: MessagingChannel;
  channelConnectionId?: string;
  assignee?: { kind: "user"; userId: string } | { kind: "none" };
  aiMode?: AiMode;
  /** Human mode and the last message is from the customer (needs a human reply). */
  waitingOnHuman?: boolean;
  tagId?: string;
  unread?: boolean;
  search?: SearchPatterns;
  impossible: boolean;
}

export function normalizeConversationFilters(
  q: Pick<ConversationListQuery, "status" | "filter" | "channel" | "channelConnectionId" | "assigneeId" | "aiMode" | "tagId" | "unread" | "q">,
  currentUserId: string,
): ConversationFilterSpec {
  const spec: ConversationFilterSpec = { impossible: false };
  if (q.status) spec.status = q.status;
  if (q.channel) spec.channel = q.channel;
  if (q.channelConnectionId) spec.channelConnectionId = q.channelConnectionId;
  if (q.tagId) spec.tagId = q.tagId;
  if (q.unread !== undefined) spec.unread = q.unread;
  if (q.assigneeId) spec.assignee = { kind: "user", userId: q.assigneeId };
  if (q.aiMode) spec.aiMode = q.aiMode;

  const setAssignee = (a: NonNullable<ConversationFilterSpec["assignee"]>) => {
    const cur = spec.assignee;
    if (cur && (cur.kind !== a.kind || (cur.kind === "user" && a.kind === "user" && cur.userId !== a.userId))) spec.impossible = true;
    spec.assignee = a;
  };
  const setAiMode = (m: AiMode) => {
    if (spec.aiMode && spec.aiMode !== m) spec.impossible = true;
    spec.aiMode = m;
  };

  switch (q.filter ?? "all") {
    case "mine":
      setAssignee({ kind: "user", userId: currentUserId });
      break;
    case "unassigned":
      setAssignee({ kind: "none" });
      break;
    case "ai":
      setAiMode("ai");
      break;
    case "human":
      setAiMode("human");
      break;
    case "waiting":
      setAiMode("human");
      spec.waitingOnHuman = true;
      break;
    case "all":
      break;
  }

  const search = searchPatterns(q.q);
  if (search) spec.search = search;
  return spec;
}

/** Drizzle WHERE conditions for a spec. The caller joins `contacts` (for search). Always workspace-scoped. */
export function conversationWhere(workspaceId: string, spec: ConversationFilterSpec): SQL[] {
  const w: SQL[] = [eq(conversations.workspaceId, workspaceId)];
  if (spec.impossible) w.push(sql`false`);
  if (spec.status) w.push(eq(conversations.status, spec.status));
  if (spec.channel) w.push(eq(conversations.channel, spec.channel));
  if (spec.channelConnectionId) w.push(eq(conversations.channelConnectionId, spec.channelConnectionId));
  if (spec.assignee?.kind === "user") w.push(eq(conversations.assigneeUserId, spec.assignee.userId));
  if (spec.assignee?.kind === "none") w.push(isNull(conversations.assigneeUserId));
  if (spec.aiMode) w.push(eq(conversations.aiMode, spec.aiMode));
  if (spec.waitingOnHuman) w.push(eq(conversations.lastMessageDirection, "inbound"));
  if (spec.unread === true) w.push(gt(conversations.unreadCount, 0));
  if (spec.unread === false) w.push(eq(conversations.unreadCount, 0));
  if (spec.tagId) {
    w.push(
      sql`exists (select 1 from ${conversationTags} where ${conversationTags.conversationId} = ${conversations.id} and ${conversationTags.workspaceId} = ${workspaceId} and ${conversationTags.tagId} = ${spec.tagId})`,
    );
  }
  if (spec.search) {
    const ors: SQL[] = [ilike(contacts.displayName, spec.search.text), ilike(conversations.lastMessagePreview, spec.search.text)];
    if (spec.search.phone) ors.push(ilike(contacts.phone, spec.search.phone));
    const any = or(...ors);
    if (any) w.push(any);
  }
  return w;
}

/** Convenience: `and(...)` of conversationWhere. */
export function conversationWhereSql(workspaceId: string, spec: ConversationFilterSpec): SQL {
  return and(...conversationWhere(workspaceId, spec)) ?? sql`true`;
}
