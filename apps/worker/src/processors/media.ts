/**
 * media.rehost: copy Meta media (expiring CDN urls / WhatsApp media ids) to S3/R2, then optionally transcribe voice
 * notes (Bangla STT via @ecom/ai). Voice notes hold the AI turn until the transcript exists (inbound-plan).
 */
import { createHash } from "node:crypto";
import { UnrecoverableError, type Job } from "bullmq";
import { MediaRehostJob, type MessageContent } from "@ecom/contracts";
import { and, conversations, eq, mediaAssets, messages, withWorkspace } from "@ecom/db";
import type { WorkerContext } from "../context.js";
import { loadConnection, toChannelConn } from "../domain/connections.js";
import { previewText, toMessageDto } from "../domain/serialize.js";
import { aiReplyJobOptions } from "../lib/queues.js";
import { Outbox } from "../lib/realtime.js";
import { ChannelSendError, type ChannelConn } from "../ports/channels.js";

/** Meta's own attachment limit is 25 MB. */
export const MAX_MEDIA_BYTES = 25 * 1024 * 1024;
/** Voice notes longer than this are not transcribed (cost guard). */
const MAX_TRANSCRIBE_BYTES = 10 * 1024 * 1024;
/** Short delay for the AI turn after a transcript arrives (the debounce already happened while transcribing). */
const AI_AFTER_TRANSCRIPT_DELAY_MS = 500;

export function createMediaProcessor(ctx: WorkerContext) {
  return async function processMedia(job: Job): Promise<{ status: string }> {
    const data = MediaRehostJob.parse(job.data);
    const ws = data.workspaceId;

    const loaded = await withWorkspace(ctx.db, ws, async (tx) => {
      const [asset] = await tx.select().from(mediaAssets).where(and(eq(mediaAssets.workspaceId, ws), eq(mediaAssets.id, data.mediaAssetId))).limit(1);
      if (!asset) return null;
      let conn = null;
      if (data.messageId) {
        const [msg] = await tx
          .select({ channelConnectionId: messages.channelConnectionId })
          .from(messages)
          .where(and(eq(messages.workspaceId, ws), eq(messages.id, data.messageId)))
          .limit(1);
        if (msg) conn = await loadConnection(tx, ws, msg.channelConnectionId);
      }
      return { asset, conn };
    });
    if (!loaded) return { status: "skipped:missing" };
    const { asset } = loaded;

    let body: Buffer | null = null;
    let mimeType = asset.mimeType;

    if (asset.status !== "ready") {
      let conn: ChannelConn | null = null;
      try {
        conn = loaded.conn && !loaded.conn.disconnectedAt && loaded.conn.encryptedToken ? toChannelConn(loaded.conn, ctx.keyRing) : null;
      } catch {
        conn = null;
      }
      try {
        const dl = await ctx.channels.downloadMedia(conn, data.sourceUrl, MAX_MEDIA_BYTES);
        body = dl.body;
        if (dl.mimeType) mimeType = dl.mimeType.split(";")[0]!.trim();
      } catch (err) {
        const permanent = err instanceof ChannelSendError && !err.retryable;
        const final = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
        if (permanent || final) {
          await markFailed(ctx, ws, asset.id, (err as Error).message);
          throw new UnrecoverableError(`media download failed: ${(err as Error).message}`);
        }
        throw err;
      }
      if (body.length > MAX_MEDIA_BYTES) {
        await markFailed(ctx, ws, asset.id, "too_large");
        throw new UnrecoverableError("media too large");
      }
      await ctx.storage.put(asset.storageKey, body, mimeType, asset.bucket);
      const checksum = createHash("sha256").update(body).digest("hex");
      await withWorkspace(ctx.db, ws, (tx) =>
        tx
          .update(mediaAssets)
          .set({ status: "ready", sizeBytes: body!.length, mimeType, checksumSha256: checksum, updatedAt: new Date() })
          .where(and(eq(mediaAssets.workspaceId, ws), eq(mediaAssets.id, asset.id))),
      );
    }

    // Transcription (voice notes).
    let transcript: string | null = asset.transcript;
    if (data.transcribe && asset.kind === "audio" && !transcript) {
      try {
        if (!body) body = await ctx.storage.get(asset.storageKey, asset.bucket, MAX_TRANSCRIBE_BYTES);
        if (body.length <= MAX_TRANSCRIBE_BYTES) {
          const res = await ctx.ai.transcribe({ workspaceId: ws, audio: body, mimeType, messageId: data.messageId ?? null });
          transcript = res.text.trim() || null;
          if (transcript || res.durationSec) {
            await withWorkspace(ctx.db, ws, (tx) =>
              tx
                .update(mediaAssets)
                .set({ transcript, ...(res.durationSec ? { durationSec: Math.round(res.durationSec) } : {}), updatedAt: new Date() })
                .where(and(eq(mediaAssets.workspaceId, ws), eq(mediaAssets.id, asset.id))),
            );
          }
        }
      } catch (err) {
        // Never leave the customer unanswered because STT failed: the AI still gets the turn (without a transcript).
        ctx.log.warn({ mediaAssetId: asset.id, err: (err as Error).message }, "transcription failed");
      }
    }

    if (data.messageId) await updateMessage(ctx, ws, data.messageId, asset.id, { mimeType, sizeBytes: body?.length ?? asset.sizeBytes, transcript }, data.transcribe);
    return { status: "ready" };
  };
}

async function markFailed(ctx: WorkerContext, ws: string, assetId: string, reason: string): Promise<void> {
  ctx.log.warn({ mediaAssetId: assetId, reason }, "media rehost failed");
  await withWorkspace(ctx.db, ws, (tx) =>
    tx.update(mediaAssets).set({ status: "failed", updatedAt: new Date() }).where(and(eq(mediaAssets.workspaceId, ws), eq(mediaAssets.id, assetId))),
  );
}

/** Writes asset details (and transcript) into the message content, republishes it, and releases a held AI turn. */
async function updateMessage(
  ctx: WorkerContext,
  ws: string,
  messageId: string,
  assetId: string,
  info: { mimeType: string; sizeBytes: number; transcript: string | null },
  releaseAi: boolean,
): Promise<void> {
  const outbox = new Outbox(ws);
  await withWorkspace(ctx.db, ws, async (tx) => {
    const [msg] = await tx.select().from(messages).where(and(eq(messages.workspaceId, ws), eq(messages.id, messageId))).for("update").limit(1);
    if (!msg) return;
    let content: MessageContent = msg.content;
    if (content.type === "media") {
      content = {
        ...content,
        attachments: content.attachments.map((a) =>
          a.mediaAssetId === assetId ? { ...a, mimeType: info.mimeType, sizeBytes: info.sizeBytes, ...(info.transcript ? { transcript: info.transcript } : {}) } : a,
        ),
      };
    }
    const text = msg.text ?? (info.transcript ? info.transcript : null);
    const [updated] = await tx
      .update(messages)
      .set({ content, text, updatedAt: new Date() })
      .where(and(eq(messages.workspaceId, ws), eq(messages.id, messageId)))
      .returning();
    if (!updated) return;
    outbox.conversation(updated.conversationId, { type: "message.content_updated", payload: toMessageDto(updated) });

    const [conv] = await tx
      .select()
      .from(conversations)
      .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, updated.conversationId)))
      .limit(1);
    if (!conv) {
      await outbox.flush(tx);
      return;
    }
    if (info.transcript && conv.lastMessageAt && conv.lastMessageAt.getTime() <= updated.sentAt.getTime()) {
      await tx
        .update(conversations)
        .set({ lastMessagePreview: previewText(content) })
        .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, conv.id)));
    }
    if (releaseAi && updated.direction === "inbound" && conv.aiMode === "ai" && conv.status !== "closed") {
      outbox.job(
        "ai.reply",
        { workspaceId: ws, conversationId: conv.id, triggerMessageId: updated.id, reason: "inbound" },
        aiReplyJobOptions(conv.id, AI_AFTER_TRANSCRIPT_DELAY_MS),
      );
    }
    await outbox.flush(tx);
  });
}
