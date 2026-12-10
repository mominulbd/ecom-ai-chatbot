/**
 * playbook.run: L1 playbooks.
 *  - welcome:           first message ever from a contact identity -> welcome DM (once per identity).
 *  - comment_reply_dm:  new FB/IG comment -> public reply (variation or AI) + one private DM, optional hide.
 * Dedupe: playbook_runs (workspace_id, dedupe_key) unique. A run left "pending" by a crash/rate-limit delay resumes;
 * each step is itself idempotent (comment reply columns, message idempotency key).
 */
import { DelayedError, type Job } from "bullmq";
import { PLAYBOOK_CONFIG_SCHEMAS, PlaybookRunJob, type MessageContent } from "@ecom/contracts";
import {
  aiSettings,
  and,
  comments,
  contacts,
  conversations,
  eq,
  messages,
  playbookRuns,
  playbooks,
  withWorkspace,
} from "@ecom/db";
import type { WorkerContext } from "../context.js";
import { sendPrivateReply, sendPublicReply, setCommentHidden, type ReplyOutcome } from "../domain/comment-replies.js";
import { inPostScope, matchesKeywords, pickVariation, renderTemplate } from "../domain/playbook-rules.js";
import { loadCommentDto, loadConversationListItem, toMessageDto } from "../domain/serialize.js";
import { jobIds } from "../lib/queues.js";
import { Outbox } from "../lib/realtime.js";
import type { CommentSuggestion } from "../ports/ai.js";

export const PLAYBOOK_PRIORITY = 3;

type RunStatus = "pending" | "done" | "skipped" | "failed";

export function createPlaybookProcessor(ctx: WorkerContext) {
  async function finishRun(ws: string, dedupeKey: string, status: RunStatus, error: string | null = null): Promise<void> {
    await withWorkspace(ctx.db, ws, (tx) =>
      tx
        .update(playbookRuns)
        .set({ status, error: error?.slice(0, 500) ?? null, finishedAt: new Date() })
        .where(and(eq(playbookRuns.workspaceId, ws), eq(playbookRuns.dedupeKey, dedupeKey))),
    );
  }

  async function runWelcome(data: PlaybookRunJob & { trigger: { type: "first_contact" } }): Promise<string> {
    const ws = data.workspaceId;
    const { conversationId } = data.trigger;
    const outbox = new Outbox(ws);
    return withWorkspace(ctx.db, ws, async (tx) => {
      const [pb] = await tx.select().from(playbooks).where(and(eq(playbooks.workspaceId, ws), eq(playbooks.key, "welcome"))).limit(1);
      const cfg = pb ? PLAYBOOK_CONFIG_SCHEMAS.welcome.safeParse(pb.config) : null;
      if (!pb?.enabled || !cfg?.success) return "skipped:disabled";
      const [conv] = await tx.select().from(conversations).where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conversationId))).limit(1);
      if (!conv || conv.status === "closed") return "skipped:no_conversation";
      if (!cfg.data.channels.includes(conv.channel as "messenger" | "instagram" | "whatsapp")) return "skipped:channel";

      const [run] = await tx
        .insert(playbookRuns)
        .values({ workspaceId: ws, playbookKey: "welcome", dedupeKey: data.dedupeKey, status: "pending", conversationId })
        .onConflictDoNothing()
        .returning({ id: playbookRuns.id });
      if (!run) return "skipped:duplicate";

      const [contact] = await tx.select({ name: contacts.displayName }).from(contacts).where(and(eq(contacts.workspaceId, ws), eq(contacts.id, conv.contactId))).limit(1);
      const [settings] = await tx.select({ businessName: aiSettings.businessName }).from(aiSettings).where(eq(aiSettings.workspaceId, ws)).limit(1);
      const text = renderTemplate(cfg.data.message, { name: contact?.name, business: settings?.businessName });
      const content: MessageContent = cfg.data.quickReplies.length > 0 ? { type: "text", text, quickReplies: cfg.data.quickReplies } : { type: "text", text };

      const now = new Date();
      const [msg] = await tx
        .insert(messages)
        .values({
          workspaceId: ws,
          conversationId,
          channelConnectionId: conv.channelConnectionId,
          direction: "outbound",
          senderType: "ai",
          origin: "playbook",
          content,
          text,
          deliveryStatus: "queued",
          idempotencyKey: `playbook:${data.dedupeKey}`,
          sentAt: now,
        })
        .onConflictDoNothing()
        .returning();
      if (msg) {
        outbox.conversation(conversationId, { type: "message.created", payload: toMessageDto(msg) });
        outbox.job(
          "outbound.send",
          { workspaceId: ws, messageId: msg.id, conversationId, channelConnectionId: conv.channelConnectionId, priority: PLAYBOOK_PRIORITY, kind: "dm" },
          { jobId: jobIds.outbound(msg.id), priority: PLAYBOOK_PRIORITY },
        );
        await tx
          .update(conversations)
          .set({ lastMessageAt: now, lastMessagePreview: text.slice(0, 140), lastMessageDirection: "outbound", updatedAt: now })
          .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conversationId)));
        const item = await loadConversationListItem(tx, ws, conversationId);
        if (item) outbox.inbox({ type: "conversation.upserted", payload: item });
      }
      await tx
        .update(playbookRuns)
        .set({ status: "done", finishedAt: now })
        .where(and(eq(playbookRuns.workspaceId, ws), eq(playbookRuns.id, run.id)));
      await outbox.flush(tx);
      return "done";
    });
  }

  async function runCommentReply(job: Job, token: string | undefined, data: PlaybookRunJob & { trigger: { type: "comment" } }): Promise<string> {
    const ws = data.workspaceId;
    const { commentId } = data.trigger;

    const pre = await withWorkspace(ctx.db, ws, async (tx) => {
      const [pb] = await tx.select().from(playbooks).where(and(eq(playbooks.workspaceId, ws), eq(playbooks.key, "comment_reply_dm"))).limit(1);
      const cfg = pb ? PLAYBOOK_CONFIG_SCHEMAS.comment_reply_dm.safeParse(pb.config) : null;
      if (!pb?.enabled || !cfg?.success) return { skip: "disabled" };
      const [c] = await tx.select().from(comments).where(and(eq(comments.workspaceId, ws), eq(comments.id, commentId))).limit(1);
      if (!c) return { skip: "missing" };
      if (c.isOwn) return { skip: "own_comment" };
      const channel = c.channel === "instagram" ? "instagram" : "fb_comments";
      if (!cfg.data.channels.includes(channel)) return { skip: "channel" };
      if (!inPostScope(c.postExternalId, cfg.data.postScope)) return { skip: "post_scope" };
      if (!matchesKeywords(c.text, cfg.data.triggerKeywords)) return { skip: "no_keyword" };

      await tx
        .insert(playbookRuns)
        .values({ workspaceId: ws, playbookKey: "comment_reply_dm", dedupeKey: data.dedupeKey, status: "pending", commentId })
        .onConflictDoNothing();
      const [run] = await tx
        .select({ status: playbookRuns.status })
        .from(playbookRuns)
        .where(and(eq(playbookRuns.workspaceId, ws), eq(playbookRuns.dedupeKey, data.dedupeKey)))
        .limit(1);
      if (run && run.status !== "pending") return { skip: `run_${run.status}` };

      const [settings] = await tx
        .select({ businessName: aiSettings.businessName, guardrails: aiSettings.guardrails, enabled: aiSettings.enabled, commentsEnabled: aiSettings.commentsEnabled })
        .from(aiSettings)
        .where(eq(aiSettings.workspaceId, ws))
        .limit(1);
      return { cfg: cfg.data, comment: c, settings: settings ?? null };
    });
    if ("skip" in pre) return `skipped:${pre.skip}`;
    const { cfg, comment, settings } = pre;

    try {
      // AI suggestions (only when configured and AI is allowed to act on comments).
      const aiAllowed = !!settings?.enabled && !!settings?.commentsEnabled;
      let suggestion: CommentSuggestion | null = null;
      if (aiAllowed && (cfg.aiPublicReply || cfg.aiPrivateReply)) {
        try {
          suggestion = await ctx.ai.suggestCommentReply({
            workspaceId: ws,
            commentId,
            hidePrices: settings?.guardrails?.hidePricesInComments ?? true,
          });
          if (suggestion.intent) {
            const outbox = new Outbox(ws);
            await withWorkspace(ctx.db, ws, async (tx) => {
              await tx.update(comments).set({ intent: suggestion!.intent, updatedAt: new Date() }).where(and(eq(comments.workspaceId, ws), eq(comments.id, commentId)));
              const dto = await loadCommentDto(tx, ws, commentId);
              if (dto) outbox.inbox({ type: "comment.upserted", payload: dto });
              await outbox.flush(tx);
            });
          }
        } catch (err) {
          // Fall back to the configured variations / message.
          ctx.log.warn({ commentId, err: (err as Error).message }, "ai comment suggestion failed; using templates");
        }
      }
      const vars = { name: comment.authorName, business: settings?.businessName };

      let publicOutcome: ReplyOutcome = "skipped";
      if (!comment.publicReplyExternalId) {
        const raw = cfg.aiPublicReply && suggestion?.publicReply ? suggestion.publicReply : pickVariation(cfg.publicReplies);
        const text = raw ? renderTemplate(raw, vars) : "";
        if (text) publicOutcome = await sendPublicReply(ctx, job, token, ws, commentId, text, "ai");
      }

      let privateOutcome: ReplyOutcome = "skipped";
      if (!comment.privateRepliedAt) {
        const raw = cfg.aiPrivateReply && suggestion?.privateReply ? suggestion.privateReply : cfg.privateMessage;
        const text = raw ? renderTemplate(raw, vars) : "";
        if (text) privateOutcome = await sendPrivateReply(ctx, job, token, ws, commentId, text, "ai", "playbook");
      }

      if (cfg.hideComment && !comment.isHidden) await setCommentHidden(ctx, ws, commentId, true);

      const failed = publicOutcome === "failed" || privateOutcome === "failed";
      await finishRun(ws, data.dedupeKey, failed ? "failed" : "done", failed ? `public:${publicOutcome} private:${privateOutcome}` : null);
      return failed ? "failed" : "done";
    } catch (err) {
      const final = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
      if (final && !(err instanceof DelayedError)) await finishRun(ws, data.dedupeKey, "failed", (err as Error).message);
      throw err;
    }
  }

  return async function processPlaybook(job: Job, token?: string): Promise<{ status: string }> {
    const data = PlaybookRunJob.parse(job.data);
    if (data.trigger.type === "first_contact") {
      return { status: await runWelcome(data as PlaybookRunJob & { trigger: { type: "first_contact" } }) };
    }
    return { status: await runCommentReply(job, token, data as PlaybookRunJob & { trigger: { type: "comment" } }) };
  };
}
