import { Injectable } from "@nestjs/common";
import type {
  AssignBody,
  ConversationCounts,
  ConversationDetail,
  ConversationListQuery,
  ConversationPage,
  ConversationStatus,
  GivebackBody,
  Message,
  SetConversationTagsBody,
  TakeoverBody,
} from "@ecom/contracts";
import { aiReplyJobOptions } from "@ecom/contracts";
import {
  and,
  contacts,
  conversations,
  conversationTags,
  desc,
  eq,
  gt,
  inArray,
  members,
  messages,
  notInArray,
  sql,
  tags,
  users,
  type Tx,
} from "@ecom/db";
import { AppError } from "@ecom/shared";
import { QueueService } from "../../queue/queue.module.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { writeAudit } from "./lib/audit.js";
import { decodeCursor, keysetBefore, toPage } from "./lib/cursor.js";
import { conversationWhere, normalizeConversationFilters } from "./lib/conversation-filters.js";
import {
  conversationSortExpr,
  findOtherOpenConversation,
  hydrateConversationRows,
  loadConversationDetail,
  lockConversation,
  selectConversationRows,
} from "./lib/conversations.repo.js";
import { isUniqueViolation } from "./lib/db-errors.js";
import { emitConversationChanged } from "./lib/inbox-events.js";
import { insertSystemEvent } from "./lib/messages.repo.js";
import { messagingWindow } from "./lib/window-policy.js";

type ConversationRecord = NonNullable<Awaited<ReturnType<typeof lockConversation>>>;

@Injectable()
export class ConversationsService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly queues: QueueService,
  ) {}

  /* --------------------------------- reads --------------------------------- */

  async list(q: ConversationListQuery): Promise<ConversationPage> {
    const ws = this.tenant.workspaceId;
    const spec = normalizeConversationFilters(q, this.tenant.userId);
    if (spec.impossible) return { items: [], nextCursor: null };
    const where = conversationWhere(ws, spec);
    const pos = decodeCursor(q.cursor);
    if (pos) where.push(keysetBefore(conversationSortExpr, conversations.id, pos));

    return this.tenant.run(async (tx) => {
      const rows = await selectConversationRows(tx, and(...where)!, { limit: q.limit + 1 });
      const pageRows = rows.slice(0, q.limit);
      const items = await hydrateConversationRows(tx, ws, pageRows);
      const byId = new Map(items.map((i) => [i.id, i]));
      return toPage(rows, q.limit, (r) => byId.get(r.id)!);
    });
  }

  async counts(): Promise<ConversationCounts> {
    const ws = this.tenant.workspaceId;
    const me = this.tenant.userId;
    const notClosed = sql`${conversations.status} <> 'closed'`;
    const [r] = await this.tenant.run((tx) =>
      tx
        .select({
          open: sql<number>`count(*) filter (where ${conversations.status} = 'open')::int`,
          pending: sql<number>`count(*) filter (where ${conversations.status} = 'pending')::int`,
          closed: sql<number>`count(*) filter (where ${conversations.status} = 'closed')::int`,
          mine: sql<number>`count(*) filter (where ${notClosed} and ${conversations.assigneeUserId} = ${me})::int`,
          unassigned: sql<number>`count(*) filter (where ${notClosed} and ${conversations.assigneeUserId} is null)::int`,
          waitingOnHuman: sql<number>`count(*) filter (where ${notClosed} and ${conversations.aiMode} = 'human' and ${conversations.lastMessageDirection} = 'inbound')::int`,
          unread: sql<number>`count(*) filter (where ${notClosed} and ${conversations.unreadCount} > 0)::int`,
        })
        .from(conversations)
        .where(eq(conversations.workspaceId, ws)),
    );
    return {
      open: r?.open ?? 0,
      pending: r?.pending ?? 0,
      closed: r?.closed ?? 0,
      mine: r?.mine ?? 0,
      unassigned: r?.unassigned ?? 0,
      waitingOnHuman: r?.waitingOnHuman ?? 0,
      unread: r?.unread ?? 0,
    };
  }

  async get(conversationId: string): Promise<ConversationDetail> {
    const ws = this.tenant.workspaceId;
    const detail = await this.tenant.run((tx) => loadConversationDetail(tx, ws, conversationId));
    if (!detail) throw AppError.notFound("Conversation", conversationId);
    return detail;
  }

  /* -------------------------------- actions -------------------------------- */

  /** Human takes over: AI paused for this thread (ai_paused_reason = takeover). */
  async takeover(conversationId: string, body: TakeoverBody): Promise<ConversationDetail> {
    const ws = this.tenant.workspaceId;
    const ctx = this.tenant.request;
    const me = this.tenant.userId;
    const canBeAssigned = this.tenant.workspace.memberId !== null; // not a support impersonator
    return this.tenant.run(async (tx) => {
      const conv = await this.mustLock(tx, conversationId);
      const assignTo = body.assignToMe && canBeAssigned ? me : conv.assigneeUserId;
      const changed = conv.aiMode !== "human" || conv.aiPausedReason !== "takeover" || assignTo !== conv.assigneeUserId;
      if (!changed) return this.detailOrThrow(tx, conversationId);

      await tx
        .update(conversations)
        .set({ aiMode: "human", aiPausedReason: "takeover", assigneeUserId: assignTo, updatedAt: new Date() })
        .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conversationId)));

      const lines: Message[] = [];
      if (conv.aiMode !== "human") {
        lines.push(
          await insertSystemEvent(tx, {
            workspaceId: ws,
            conversationId,
            channelConnectionId: conv.channelConnectionId,
            event: "takeover",
            params: { name: ctx.user?.name ?? "" },
            actorUserId: me,
          }),
        );
      }
      await writeAudit(tx, ws, ctx, {
        action: "conversation.taken_over",
        targetType: "conversation",
        targetId: conversationId,
        diff: { aiMode: [conv.aiMode, "human"], assigneeUserId: [conv.assigneeUserId, assignTo] },
      });
      await emitConversationChanged(tx, ws, conversationId, { state: true, counts: true, messages: lines });
      return this.detailOrThrow(tx, conversationId);
    });
  }

  /** Give the thread back to the AI; optionally let the AI answer the pending customer message now. */
  async giveback(conversationId: string, body: GivebackBody): Promise<ConversationDetail> {
    const ws = this.tenant.workspaceId;
    const ctx = this.tenant.request;
    const me = this.tenant.userId;
    const result = await this.tenant.run(async (tx) => {
      const conv = await this.mustLock(tx, conversationId);
      let triggerMessageId: string | null = null;

      if (conv.aiMode !== "ai") {
        await tx
          .update(conversations)
          .set({ aiMode: "ai", aiPausedReason: null, handoffReason: null, handoffAt: null, updatedAt: new Date() })
          .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conversationId)));
        const line = await insertSystemEvent(tx, {
          workspaceId: ws,
          conversationId,
          channelConnectionId: conv.channelConnectionId,
          event: "giveback",
          params: { name: ctx.user?.name ?? "" },
          actorUserId: me,
        });
        await writeAudit(tx, ws, ctx, {
          action: "conversation.given_back",
          targetType: "conversation",
          targetId: conversationId,
          diff: { aiMode: [conv.aiMode, "ai"], aiPausedReason: [conv.aiPausedReason, null] },
        });
        await emitConversationChanged(tx, ws, conversationId, { state: true, counts: true, messages: [line] });
      }

      // Reply now only when the customer is waiting (last message inbound) and the 24h window is open.
      if (body.replyNow && conv.status !== "closed" && conv.lastMessageDirection === "inbound" && messagingWindow(conv.lastCustomerMessageAt).isOpen) {
        const [lastInbound] = await tx
          .select({ id: messages.id })
          .from(messages)
          .where(and(eq(messages.workspaceId, ws), eq(messages.conversationId, conversationId), eq(messages.direction, "inbound")))
          .orderBy(desc(messages.sentAt), desc(messages.id))
          .limit(1);
        triggerMessageId = lastInbound?.id ?? null;
      }
      return { detail: await this.detailOrThrow(tx, conversationId), triggerMessageId };
    });

    if (result.triggerMessageId) {
      // Same debounce id the worker uses for inbound turns, so a burst is answered once.
      await this.queues.add(
        "ai.reply",
        { workspaceId: ws, conversationId, triggerMessageId: result.triggerMessageId, reason: "giveback" },
        aiReplyJobOptions(conversationId, 500),
      );
    }
    return result.detail;
  }

  /** Assign / unassign. Agents may only assign to themselves or release their own conversation. */
  async assign(conversationId: string, body: AssignBody): Promise<ConversationDetail> {
    const ws = this.tenant.workspaceId;
    const ctx = this.tenant.request;
    const me = this.tenant.userId;
    const isManager = this.tenant.hasRole("owner", "admin");
    return this.tenant.run(async (tx) => {
      const conv = await this.mustLock(tx, conversationId);
      const target = body.assigneeUserId;
      if (target === conv.assigneeUserId) return this.detailOrThrow(tx, conversationId);

      if (!isManager) {
        const selfAssign = target === me;
        const releaseOwn = target === null && conv.assigneeUserId === me;
        if (!selfAssign && !releaseOwn) throw AppError.forbidden("Agents can only assign conversations to themselves");
      }

      let assigneeName = "";
      if (target) {
        const [member] = await tx
          .select({ userId: members.userId, name: users.name })
          .from(members)
          .innerJoin(users, eq(users.id, members.userId))
          .where(and(eq(members.workspaceId, ws), eq(members.userId, target)))
          .limit(1);
        if (!member) throw AppError.validation({ assigneeUserId: ["not_a_member"] }, "Assignee is not a member of this workspace");
        assigneeName = member.name;
      }

      await tx
        .update(conversations)
        .set({ assigneeUserId: target, updatedAt: new Date() })
        .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conversationId)));

      const line = await insertSystemEvent(tx, {
        workspaceId: ws,
        conversationId,
        channelConnectionId: conv.channelConnectionId,
        event: target ? "assigned" : "unassigned",
        params: target ? { name: assigneeName, by: ctx.user?.name ?? "" } : { by: ctx.user?.name ?? "" },
        actorUserId: me,
      });
      await writeAudit(tx, ws, ctx, {
        action: "conversation.assigned",
        targetType: "conversation",
        targetId: conversationId,
        diff: { assigneeUserId: [conv.assigneeUserId, target] },
      });

      let contactName = "";
      if (target && target !== me) {
        const [c] = await tx
          .select({ name: contacts.displayName })
          .from(contacts)
          .where(and(eq(contacts.workspaceId, ws), eq(contacts.id, conv.contactId)))
          .limit(1);
        contactName = c?.name ?? "";
      }
      await emitConversationChanged(tx, ws, conversationId, {
        state: true,
        counts: true,
        messages: [line],
        extra:
          target && target !== me
            ? [
                {
                  to: "user",
                  userId: target,
                  event: {
                    type: "notification",
                    payload: {
                      id: `assigned-${conversationId}-${Date.now()}`,
                      kind: "assigned",
                      workspaceId: ws,
                      titleKey: "notifications.assigned",
                      params: { by: ctx.user?.name ?? "", contactName },
                      href: `/inbox/${conversationId}`,
                    },
                  },
                },
              ]
            : [],
      });
      return this.detailOrThrow(tx, conversationId);
    });
  }

  async updateStatus(conversationId: string, status: ConversationStatus): Promise<ConversationDetail> {
    const ws = this.tenant.workspaceId;
    const ctx = this.tenant.request;
    return this.tenant.run(async (tx) => {
      const conv = await this.mustLock(tx, conversationId);
      if (conv.status === status) return this.detailOrThrow(tx, conversationId);
      await this.setStatus(tx, conv, status);
      const line = await insertSystemEvent(tx, {
        workspaceId: ws,
        conversationId,
        channelConnectionId: conv.channelConnectionId,
        event: "status_changed",
        params: { status, by: ctx.user?.name ?? "" },
        actorUserId: this.tenant.userId,
      });
      await writeAudit(tx, ws, ctx, {
        action: "conversation.status_changed",
        targetType: "conversation",
        targetId: conversationId,
        diff: { status: [conv.status, status] },
      });
      await emitConversationChanged(tx, ws, conversationId, { state: true, counts: true, messages: [line] });
      return this.detailOrThrow(tx, conversationId);
    });
  }

  /**
   * Status change incl. re-open rules (shared with the composer, which re-opens closed threads).
   * A closed thread can only be re-opened when the contact identity has no other open thread.
   */
  async setStatus(tx: Tx, conv: ConversationRecord, status: ConversationStatus): Promise<void> {
    const ws = this.tenant.workspaceId;
    if (conv.status === "closed" && status !== "closed") {
      const other = await findOtherOpenConversation(tx, ws, conv.contactIdentityId, conv.id);
      if (other) {
        throw new AppError("CONFLICT", "This contact already has another open conversation", {
          details: { reason: "other_open_conversation", conversationId: other },
        });
      }
    }
    try {
      await tx.transaction(async (sp) => {
        await sp
          .update(conversations)
          .set({ status, closedAt: status === "closed" ? new Date() : null, updatedAt: new Date() })
          .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conv.id)));
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new AppError("CONFLICT", "This contact already has another open conversation", { details: { reason: "other_open_conversation" } });
      }
      throw err;
    }
  }

  /** Replaces the conversation's tag set. */
  async setTags(conversationId: string, body: SetConversationTagsBody): Promise<ConversationDetail> {
    const ws = this.tenant.workspaceId;
    const tagIds = [...new Set(body.tagIds)];
    return this.tenant.run(async (tx) => {
      await this.mustLock(tx, conversationId);
      if (tagIds.length > 0) {
        const found = await tx
          .select({ id: tags.id })
          .from(tags)
          .where(and(eq(tags.workspaceId, ws), inArray(tags.id, tagIds)));
        if (found.length !== tagIds.length) {
          const known = new Set(found.map((t) => t.id));
          throw AppError.validation({ tagIds: tagIds.filter((id) => !known.has(id)).map((id) => `unknown_tag:${id}`) }, "Unknown tag");
        }
      }
      await tx
        .delete(conversationTags)
        .where(
          and(
            eq(conversationTags.workspaceId, ws),
            eq(conversationTags.conversationId, conversationId),
            ...(tagIds.length > 0 ? [notInArray(conversationTags.tagId, tagIds)] : []),
          ),
        );
      if (tagIds.length > 0) {
        await tx
          .insert(conversationTags)
          .values(tagIds.map((tagId) => ({ workspaceId: ws, conversationId, tagId })))
          .onConflictDoNothing();
      }
      await emitConversationChanged(tx, ws, conversationId);
      return this.detailOrThrow(tx, conversationId);
    });
  }

  async markRead(conversationId: string): Promise<{ ok: true }> {
    const ws = this.tenant.workspaceId;
    await this.tenant.run(async (tx) => {
      const updated = await tx
        .update(conversations)
        .set({ unreadCount: 0 })
        .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conversationId), gt(conversations.unreadCount, 0)))
        .returning({ id: conversations.id });
      if (updated.length === 0) {
        const [exists] = await tx
          .select({ id: conversations.id })
          .from(conversations)
          .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conversationId)))
          .limit(1);
        if (!exists) throw AppError.notFound("Conversation", conversationId);
        return;
      }
      await emitConversationChanged(tx, ws, conversationId, { counts: true });
    });
    return { ok: true };
  }

  /* -------------------------------- helpers -------------------------------- */

  async mustLock(tx: Tx, conversationId: string): Promise<ConversationRecord> {
    const conv = await lockConversation(tx, this.tenant.workspaceId, conversationId);
    if (!conv) throw AppError.notFound("Conversation", conversationId);
    return conv;
  }

  private async detailOrThrow(tx: Tx, conversationId: string): Promise<ConversationDetail> {
    const detail = await loadConversationDetail(tx, this.tenant.workspaceId, conversationId);
    if (!detail) throw AppError.notFound("Conversation", conversationId);
    return detail;
  }
}
