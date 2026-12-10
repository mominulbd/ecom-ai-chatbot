import { Inject, Injectable } from "@nestjs/common";
import {
  checkTemplateParameters,
  renderTemplateText,
  type Attachment,
  type Message,
  type MessageContent,
  type MessageListQuery,
  type MessagePage,
  type MessagingChannel,
  type OutboundSendKind,
  type SendMessageBody,
  type SendTemplateMessageBody,
} from "@ecom/contracts";
import { and, channelConnections, conversations, eq, inArray, mediaAssets, messages, sql, whatsappTemplates, type Tx } from "@ecom/db";
import { AppError, type Logger } from "@ecom/shared";
import { APP_LOGGER } from "../../config/config.module.js";
import { QueueService } from "../../queue/queue.module.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { writeRealtimeOutbox } from "../../realtime/outbox.js";
import { ConversationsService } from "./conversations.service.js";
import { decodeCursor, keysetBefore, toPage } from "./lib/cursor.js";
import { emitConversationChanged } from "./lib/inbox-events.js";
import { contentText, insertSystemEvent, loadMessage, previewOf, selectMessageRows, toMessage } from "./lib/messages.repo.js";
import { assertAgentCanSend } from "./lib/window-policy.js";

/** Outbound priority lanes (conventions §8): agent 1, AI 2, playbook 3. */
const PRIORITY = { agent: 1, ai: 2, playbook: 3 } as const;

const MEDIA_KIND_TO_ATTACHMENT: Record<string, Attachment["kind"]> = { image: "image", audio: "audio", video: "video", file: "file" };

@Injectable()
export class MessagesService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly queues: QueueService,
    private readonly conversationsService: ConversationsService,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {}

  /** Thread messages, newest first (keyset on sent_at, id). */
  async list(conversationId: string, q: MessageListQuery): Promise<MessagePage> {
    const ws = this.tenant.workspaceId;
    const pos = decodeCursor(q.cursor);
    return this.tenant.run(async (tx) => {
      const [conv] = await tx
        .select({ id: conversations.id })
        .from(conversations)
        .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conversationId)))
        .limit(1);
      if (!conv) throw AppError.notFound("Conversation", conversationId);
      const where = [eq(messages.workspaceId, ws), eq(messages.conversationId, conversationId)];
      if (pos) where.push(keysetBefore(messages.sentAt, messages.id, pos));
      const rows = await selectMessageRows(tx, and(...where)!, q.limit + 1);
      return toPage(rows, q.limit, toMessage);
    });
  }

  /**
   * Agent reply. Persists the message (delivery_status = queued, idempotency key = clientMessageId) BEFORE
   * enqueueing outbound.send, enforces the 24h window, and takes the thread over from the AI.
   * Retries with the same clientMessageId return the existing message (no duplicate send).
   */
  async send(conversationId: string, body: SendMessageBody): Promise<Message> {
    const result = await this.persistAgentMessage(conversationId, body.clientMessageId, async (tx, conv) => {
      assertAgentCanSend(conv.channel as MessagingChannel, conv.lastCustomerMessageAt);
      return this.buildContent(tx, body);
    });
    if (!result.enqueue) return result.message;
    return this.enqueue(result.message, result.channelConnectionId, PRIORITY.agent, `out-${result.message.id}`, "dm");
  }

  /**
   * Agent sends an APPROVED WhatsApp template. Allowed regardless of the 24 h window (that is what templates are
   * for). Stores the filled-in text plus the template snapshot and parameters; the worker builds the Graph payload.
   */
  async sendTemplate(conversationId: string, body: SendTemplateMessageBody): Promise<Message> {
    const ws = this.tenant.workspaceId;
    const result = await this.persistAgentMessage(conversationId, body.clientMessageId, async (tx, conv, channel) => {
      if (conv.channel !== "whatsapp") {
        throw new AppError("PRECONDITION_FAILED", "Templates can only be sent on WhatsApp", { details: { reason: "template_whatsapp_only" } });
      }
      const [tpl] = await tx
        .select()
        .from(whatsappTemplates)
        .where(and(eq(whatsappTemplates.workspaceId, ws), eq(whatsappTemplates.id, body.templateId)))
        .limit(1);
      if (!tpl) throw AppError.notFound("WhatsAppTemplate", body.templateId);
      if (tpl.channelConnectionId !== channel.id && tpl.wabaId !== channel.externalParentId) {
        throw new AppError("PRECONDITION_FAILED", "The template belongs to another WhatsApp account", { details: { reason: "template_other_account" } });
      }
      if (tpl.status !== "APPROVED") {
        throw new AppError("PRECONDITION_FAILED", `Template is ${tpl.status}; only approved templates can be sent`, {
          details: { reason: "template_not_approved", status: tpl.status },
        });
      }
      const components = tpl.components;
      if ((components.unsupported ?? []).length > 0) {
        throw new AppError("PRECONDITION_FAILED", "This template uses components the app cannot send", {
          details: { reason: "template_unsupported", unsupported: components.unsupported },
        });
      }
      const fieldErrors = checkTemplateParameters(components, body.parameters);
      let headerMediaAssetId: string | null = null;
      if (components.header && components.header.format !== "TEXT") {
        headerMediaAssetId = body.headerMediaId ?? components.header.exampleMediaId ?? null;
        const wanted = components.header.format === "IMAGE" ? "image" : components.header.format === "VIDEO" ? "video" : "file";
        const [asset] = headerMediaAssetId
          ? await tx
              .select({ kind: mediaAssets.kind, status: mediaAssets.status })
              .from(mediaAssets)
              .where(and(eq(mediaAssets.workspaceId, ws), eq(mediaAssets.id, headerMediaAssetId)))
              .limit(1)
          : [];
        if (!headerMediaAssetId) fieldErrors["headerMediaId"] = ["required"];
        else if (!asset || asset.status !== "ready") fieldErrors["headerMediaId"] = ["media_not_ready"];
        else if (asset.kind !== wanted) fieldErrors["headerMediaId"] = ["media_format_mismatch"];
      }
      if (Object.keys(fieldErrors).length > 0) throw AppError.validation(fieldErrors, "Template parameters do not match the template");
      return {
        type: "template",
        name: tpl.name,
        language: tpl.language,
        text: renderTemplateText(components, body.parameters),
        templateId: tpl.id,
        category: tpl.category,
        components,
        parameters: body.parameters,
        headerMediaAssetId,
      } satisfies MessageContent;
    });
    if (!result.enqueue) return result.message;
    return this.enqueue(result.message, result.channelConnectionId, PRIORITY.agent, `out-${result.message.id}`, "whatsapp_template");
  }

  /**
   * Shared agent-send transaction. Persists the message (delivery_status = queued, idempotency key = clientMessageId)
   * BEFORE the caller enqueues outbound.send, and takes the thread over from the AI. `prepare` enforces the policy
   * and builds the content. Retries with the same clientMessageId return the existing message (no duplicate send).
   */
  private async persistAgentMessage(
    conversationId: string,
    clientMessageId: string,
    prepare: (tx: Tx, conv: Awaited<ReturnType<ConversationsService["mustLock"]>>, channel: Awaited<ReturnType<MessagesService["channelFor"]>>) => Promise<MessageContent>,
  ): Promise<{ message: Message; enqueue: boolean; channelConnectionId: string }> {
    const ws = this.tenant.workspaceId;
    const me = this.tenant.userId;
    const ctx = this.tenant.request;
    const canBeAssigned = this.tenant.workspace.memberId !== null;
    const idempotencyKey = `agent:${clientMessageId}`;

    return this.tenant.run(async (tx) => {
      const existing = await this.findByIdempotencyKey(tx, idempotencyKey);
      if (existing) {
        if (existing.conversationId !== conversationId) {
          throw AppError.conflict("clientMessageId was already used in another conversation", { reason: "client_message_id_reused" });
        }
        return { message: (await loadMessage(tx, ws, existing.id))!, enqueue: existing.deliveryStatus === "queued", channelConnectionId: existing.channelConnectionId };
      }

      const conv = await this.conversationsService.mustLock(tx, conversationId);
      const channel = await this.channelFor(tx, conv.channelConnectionId);
      const content = await prepare(tx, conv, channel);
      const text = contentText(content);
      const now = new Date();

      // Lines and state changes caused by the reply (system lines first so they sort before the message).
      const lines: Message[] = [];
      const takingOver = conv.aiMode === "ai";
      if (takingOver) {
        lines.push(
          await insertSystemEvent(tx, {
            workspaceId: ws,
            conversationId,
            channelConnectionId: conv.channelConnectionId,
            event: "takeover",
            params: { name: ctx.user?.name ?? "" },
            actorUserId: me,
            at: now,
          }),
        );
      }
      const reopening = conv.status === "closed";
      if (reopening) await this.conversationsService.setStatus(tx, conv, "open");

      const [inserted] = await tx
        .insert(messages)
        .values({
          workspaceId: ws,
          conversationId,
          channelConnectionId: channel.id,
          direction: "outbound",
          senderType: "agent",
          senderUserId: me,
          origin: "app",
          content,
          text,
          deliveryStatus: "queued",
          clientMessageId,
          idempotencyKey,
          sentAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: messages.id });
      if (!inserted) {
        // Concurrent request with the same clientMessageId won the race.
        const raced = await this.findByIdempotencyKey(tx, idempotencyKey);
        if (!raced) throw AppError.conflict("Duplicate message");
        return { message: (await loadMessage(tx, ws, raced.id))!, enqueue: false, channelConnectionId: raced.channelConnectionId };
      }

      const assignee = conv.assigneeUserId ?? (canBeAssigned ? me : null);
      await tx
        .update(conversations)
        .set({
          lastMessageAt: now,
          lastMessagePreview: previewOf(content),
          lastMessageDirection: "outbound",
          unreadCount: 0,
          aiMode: "human",
          aiPausedReason: takingOver ? "takeover" : conv.aiPausedReason,
          assigneeUserId: assignee,
          updatedAt: now,
        })
        .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conversationId)));

      const message = (await loadMessage(tx, ws, inserted.id))!;
      const stateChanged = takingOver || reopening || assignee !== conv.assigneeUserId;
      await emitConversationChanged(tx, ws, conversationId, {
        state: stateChanged,
        counts: stateChanged || conv.unreadCount > 0 || conv.lastMessageDirection === "inbound",
        messages: [...lines, message],
      });
      return { message, enqueue: true, channelConnectionId: channel.id };
    });
  }

  /** Re-queue a failed (or ambiguous "unknown") outbound message. The window is checked again. */
  async retry(conversationId: string, messageId: string): Promise<Message> {
    const ws = this.tenant.workspaceId;
    const result = await this.tenant.run(async (tx) => {
      const [msg] = await tx
        .select({
          id: messages.id,
          direction: messages.direction,
          senderType: messages.senderType,
          deliveryStatus: messages.deliveryStatus,
          channelConnectionId: messages.channelConnectionId,
          sendAttempts: messages.sendAttempts,
          contentType: sql<string>`${messages.content} ->> 'type'`,
        })
        .from(messages)
        .where(and(eq(messages.workspaceId, ws), eq(messages.conversationId, conversationId), eq(messages.id, messageId)))
        .limit(1);
      if (!msg) throw AppError.notFound("Message", messageId);
      if (msg.direction !== "outbound" || (msg.senderType !== "agent" && msg.senderType !== "ai")) {
        throw AppError.badRequest("Only outbound agent or AI messages can be retried");
      }
      if (msg.deliveryStatus !== "failed" && msg.deliveryStatus !== "unknown") {
        throw new AppError("INVALID_STATUS_TRANSITION", `Message is ${msg.deliveryStatus}; only failed or unknown messages can be retried`, {
          details: { deliveryStatus: msg.deliveryStatus },
        });
      }
      const conv = await this.conversationsService.mustLock(tx, conversationId);
      await this.channelFor(tx, msg.channelConnectionId);
      // Approved WhatsApp templates are allowed outside the window.
      if (msg.contentType !== "template") assertAgentCanSend(conv.channel as MessagingChannel, conv.lastCustomerMessageAt);

      const updated = await tx
        .update(messages)
        .set({ deliveryStatus: "queued", errorCode: null, errorMessage: null, updatedAt: new Date() })
        .where(and(eq(messages.workspaceId, ws), eq(messages.id, messageId), inArray(messages.deliveryStatus, ["failed", "unknown"])))
        .returning({ id: messages.id, clientMessageId: messages.clientMessageId });
      if (updated.length === 0) throw AppError.conflict("Message is already being retried");

      await writeRealtimeOutbox(tx, ws, [
        {
          to: "conversation",
          conversationId,
          event: {
            type: "message.updated",
            payload: { messageId, clientMessageId: updated[0]!.clientMessageId, deliveryStatus: "queued", error: null },
          },
        },
      ]);
      return {
        message: (await loadMessage(tx, ws, messageId))!,
        channelConnectionId: msg.channelConnectionId,
        priority: msg.senderType === "agent" ? PRIORITY.agent : PRIORITY.ai,
        attempt: msg.sendAttempts,
        kind: (msg.contentType === "template" ? "whatsapp_template" : "dm") as OutboundSendKind,
      };
    });
    return this.enqueue(result.message, result.channelConnectionId, result.priority, `out-${messageId}-retry-${result.attempt}-${Date.now()}`, result.kind);
  }

  /* -------------------------------- helpers -------------------------------- */

  private async findByIdempotencyKey(tx: Tx, key: string) {
    const [row] = await tx
      .select({
        id: messages.id,
        conversationId: messages.conversationId,
        deliveryStatus: messages.deliveryStatus,
        channelConnectionId: messages.channelConnectionId,
      })
      .from(messages)
      .where(and(eq(messages.workspaceId, this.tenant.workspaceId), eq(messages.idempotencyKey, key)))
      .limit(1);
    return row ?? null;
  }

  /** The conversation's channel must be connected and authorized. */
  private async channelFor(tx: Tx, channelConnectionId: string) {
    const [ch] = await tx
      .select({
        id: channelConnections.id,
        status: channelConnections.status,
        disconnectedAt: channelConnections.disconnectedAt,
        externalParentId: channelConnections.externalParentId,
      })
      .from(channelConnections)
      .where(and(eq(channelConnections.workspaceId, this.tenant.workspaceId), eq(channelConnections.id, channelConnectionId)))
      .limit(1);
    if (!ch || ch.status === "disconnected" || ch.disconnectedAt) {
      throw new AppError("PRECONDITION_FAILED", "The channel of this conversation is disconnected", { details: { reason: "channel_disconnected", channelConnectionId } });
    }
    if (ch.status === "needs_reauth") {
      throw new AppError("CHANNEL_NEEDS_REAUTH", "The channel must be reconnected before sending", { details: { channelConnectionId } });
    }
    return ch;
  }

  private async buildContent(tx: Tx, body: SendMessageBody): Promise<MessageContent> {
    const text = body.text?.trim() ? body.text.trim() : null;
    const mediaIds = [...new Set(body.attachmentMediaIds ?? [])];
    if (mediaIds.length === 0) {
      return { type: "text", text: text ?? "", ...(body.quickReplies?.length ? { quickReplies: body.quickReplies } : {}) };
    }
    if (body.quickReplies?.length) {
      throw AppError.validation({ quickReplies: ["not_supported_with_attachments"] }, "Quick replies cannot be combined with attachments");
    }
    const assets = await tx
      .select({
        id: mediaAssets.id,
        kind: mediaAssets.kind,
        status: mediaAssets.status,
        mimeType: mediaAssets.mimeType,
        fileName: mediaAssets.fileName,
        sizeBytes: mediaAssets.sizeBytes,
        durationSec: mediaAssets.durationSec,
      })
      .from(mediaAssets)
      .where(and(eq(mediaAssets.workspaceId, this.tenant.workspaceId), inArray(mediaAssets.id, mediaIds)));
    const byId = new Map(assets.map((a) => [a.id, a]));
    const problems: string[] = [];
    for (const id of mediaIds) {
      const a = byId.get(id);
      if (!a) problems.push(`unknown_media:${id}`);
      else if (a.status !== "ready") problems.push(`media_not_ready:${id}`);
    }
    if (problems.length > 0) throw AppError.validation({ attachmentMediaIds: problems }, "Invalid attachments");

    const attachments: Attachment[] = mediaIds.map((id) => {
      const a = byId.get(id)!;
      return {
        kind: MEDIA_KIND_TO_ATTACHMENT[a.kind] ?? "file",
        mediaAssetId: a.id,
        // Resolved to a signed URL by the media layer when rendering / sending.
        url: null,
        mimeType: a.mimeType,
        fileName: a.fileName,
        sizeBytes: a.sizeBytes,
        durationSec: a.durationSec,
      };
    });
    return { type: "media", text, attachments };
  }

  /**
   * Enqueues outbound.send after commit. If Redis is unavailable the message is marked failed
   * (the UI offers "retry") instead of staying queued forever.
   */
  private async enqueue(message: Message, channelConnectionId: string, priority: number, jobId: string, kind: OutboundSendKind): Promise<Message> {
    const ws = this.tenant.workspaceId;
    try {
      await this.queues.add(
        "outbound.send",
        { workspaceId: ws, messageId: message.id, conversationId: message.conversationId, channelConnectionId, priority, kind },
        { jobId, priority },
      );
      return message;
    } catch (err) {
      this.log.error({ err, messageId: message.id }, "outbound.send enqueue failed");
      const error = { code: "ENQUEUE_FAILED", message: "The message could not be queued for sending" };
      return this.tenant.run(async (tx) => {
        await tx
          .update(messages)
          .set({ deliveryStatus: "failed", errorCode: error.code, errorMessage: error.message, updatedAt: sql`now()` })
          .where(and(eq(messages.workspaceId, ws), eq(messages.id, message.id), eq(messages.deliveryStatus, "queued")));
        await writeRealtimeOutbox(tx, ws, [
          {
            to: "conversation",
            conversationId: message.conversationId,
            event: { type: "message.updated", payload: { messageId: message.id, clientMessageId: message.clientMessageId, deliveryStatus: "failed", error } },
          },
        ]);
        return (await loadMessage(tx, ws, message.id)) ?? { ...message, deliveryStatus: "failed", error };
      });
    }
  }
}
