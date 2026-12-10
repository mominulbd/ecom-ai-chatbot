/** Binds the worker's AiPort to the @ecom/ai AiEngine (one engine per process). */
import { createAiEngine } from "@ecom/ai";
import type { Database } from "@ecom/db";
import type { Logger, WorkerEnv } from "@ecom/shared";
import type { AiPort, CommentSuggestion } from "./ai.js";

export function createAiPort(db: Database, env: WorkerEnv, log: Logger): AiPort {
  const engine = createAiEngine({ db, config: env, logger: log });

  return {
    async runAgentTurn(input) {
      const r = await engine.runAgentTurn({
        workspaceId: input.workspaceId,
        conversationId: input.conversationId,
        channel: input.channel,
        triggerMessageId: input.triggerMessageId,
        isFirstAiReply: input.firstAiTurn,
        mode: "live",
        ...(input.signal ? { signal: input.signal } : {}),
      });
      return {
        status: r.status,
        skipReason: r.skipReason,
        reply: r.reply,
        handoff: r.handoff ? { reason: r.handoff.reason, summary: r.handoff.summary, suggestedReply: r.handoff.suggestedReply } : null,
        orderDraft: r.orderDraft,
        meta: r.meta,
      };
    },

    async embed({ workspaceId, texts }) {
      const r = await engine.embed(workspaceId, texts);
      return { embeddings: r.embeddings, model: r.embeddingModel };
    },

    async transcribe({ workspaceId, audio, conversationId, messageId }) {
      const r = await engine.transcribe({ workspaceId, audio: new Uint8Array(audio), conversationId: conversationId ?? null, messageId: messageId ?? null });
      return { text: r.text, language: r.language, durationSec: r.durationSec };
    },

    async suggestCommentReply(input) {
      // "live": throws when the AI / comment replies are off, so the playbook falls back to its templates.
      const r = await engine.suggestCommentReply({ ...input, mode: "live" });
      return { publicReply: r.publicReply, privateReply: r.privateReply, intent: r.intent };
    },
  };
}
