import { and, comments, eq, withWorkspace, type Database } from "@ecom/db";
import type { CommentIntent } from "@ecom/contracts";
import type { Logger } from "@ecom/shared";
import { runAgentTurn, type AgentTurnInput, type AgentTurnResult } from "./agent.js";
import type { AiConfig } from "./config.js";
import { embedTexts, type EmbedResult } from "./embeddings.js";
import type { HandoffReason } from "./escalation.js";
import { LlmUnavailableError } from "./errors.js";
import { LLMGateway } from "./gateway.js";
import type { AgentMessage } from "./prompt.js";
import { generateHandoffSummary, summarizeConversation, type HandoffSummary } from "./summary.js";
import { searchKnowledge, type KnowledgeHit } from "./tools/knowledge.js";
import { transcribeVoiceNote, type TranscribeInput, type TranscribeResult } from "./transcribe.js";
import { PriceBook, UsageWriter } from "./usage.js";

export interface CreateAiEngineOptions {
  db: Database;
  /** The validated AI env subset (apiEnvSchema / workerEnvSchema include it). */
  config: AiConfig;
  logger?: Logger;
}

/**
 * Process-wide AI engine. Create once per process (API, worker) and reuse: it holds the provider clients,
 * circuit breaker state and the model price cache.
 *
 *   const ai = createAiEngine({ db, config: env, logger });
 *   const result = await ai.runAgentTurn({ workspaceId, conversationId });
 */
export class AiEngine {
  readonly gateway: LLMGateway;
  readonly usage: UsageWriter;

  constructor(private readonly opts: CreateAiEngineOptions) {
    this.gateway = new LLMGateway(opts.config, opts.logger);
    this.usage = new UsageWriter(opts.db, new PriceBook(opts.db, opts.logger), opts.logger);
  }

  /** Main entry used by the worker (ai.reply) and the test lab. */
  runAgentTurn(input: AgentTurnInput): Promise<AgentTurnResult> {
    return runAgentTurn({ db: this.opts.db, gateway: this.gateway, usage: this.usage, ...(this.opts.logger ? { log: this.opts.logger } : {}) }, input);
  }

  /** Embeddings for knowledge chunks (worker knowledge.embed). Store `embeddingModel` in knowledge_chunks.embedding_model. */
  embed(workspaceId: string, texts: string[], signal?: AbortSignal): Promise<EmbedResult> {
    return embedTexts(this.gateway, texts, { workspaceId, sink: this.usage, ...(signal ? { signal } : {}) });
  }

  /** Bangla voice-note transcription (worker media.rehost with transcribe=true). */
  transcribe(input: Omit<TranscribeInput, "sink">): Promise<TranscribeResult> {
    return transcribeVoiceNote(this.gateway, { ...input, sink: this.usage });
  }

  handoffSummary(input: { workspaceId: string; conversationId?: string | null; messages: AgentMessage[]; reason: HandoffReason; detail?: string | null }): Promise<HandoffSummary> {
    return generateHandoffSummary(this.gateway, { ...input, sink: this.usage, ...(this.opts.logger ? { log: this.opts.logger } : {}) });
  }

  summarizeConversation(input: { workspaceId: string; conversationId?: string | null; previousSummary?: string | null; messages: AgentMessage[] }): Promise<string> {
    return summarizeConversation(this.gateway, { ...input, sink: this.usage });
  }

  /**
   * Drafts a public reply (comment rules: short, no prices when guardrails hide them) and a private DM opener for
   * one comment. `mode: "suggest"` (agent assist) runs even when the AI is off; `mode: "live"` (playbooks) throws
   * when the AI or comment replies are disabled, so callers fall back to their templates.
   */
  async suggestCommentReply(input: {
    workspaceId: string;
    commentId: string;
    hidePrices?: boolean;
    mode?: "live" | "suggest";
    signal?: AbortSignal;
  }): Promise<{ publicReply: string; privateReply: string | null; intent: CommentIntent | null }> {
    const mode = input.mode ?? "suggest";
    const [comment] = await withWorkspace(this.opts.db, input.workspaceId, (tx) =>
      tx
        .select({ text: comments.text, channel: comments.channel, authorName: comments.authorName, intent: comments.intent })
        .from(comments)
        .where(and(eq(comments.workspaceId, input.workspaceId), eq(comments.id, input.commentId)))
        .limit(1),
    );
    if (!comment) throw new Error(`comment ${input.commentId} not found`);
    const messages: AgentMessage[] = [{ role: "customer", text: comment.text }];
    const base = { workspaceId: input.workspaceId, conversationId: null, messages, mode, ...(input.signal ? { signal: input.signal } : {}) } as const;
    const pub = await this.runAgentTurn({ ...base, channel: "fb_comments", contact: { name: comment.authorName } });
    if (pub.status === "skipped") throw new Error(`comment reply skipped: ${pub.skipReason ?? "unknown"}`);
    // The canned "we'll get back to you" text is not a suggestion: report the outage to the caller instead.
    if (pub.handoff?.reason === "ai_unavailable") throw new LlmUnavailableError("No AI model could draft a comment reply", pub.debug.attempts);
    const publicReply = (pub.reply?.text ?? pub.handoff?.suggestedReply ?? "").trim();
    // Private reply opens a DM on the matching messaging channel; no disclosure prefix (a human sends it).
    const dmChannel = comment.channel === "instagram" ? "instagram" : "messenger";
    let privateReply: string | null = null;
    try {
      const dm = await this.runAgentTurn({ ...base, channel: dmChannel, isFirstAiReply: false, contact: { name: comment.authorName } });
      if (dm.handoff?.reason !== "ai_unavailable") privateReply = (dm.reply?.text ?? dm.handoff?.suggestedReply ?? "").trim() || null;
    } catch (err) {
      this.opts.logger?.warn({ err: (err as Error).message }, "private reply suggestion failed");
    }
    if (!publicReply && !privateReply) throw new Error("the AI returned no comment reply");
    return { publicReply, privateReply, intent: comment.intent ?? null };
  }

  /** Hybrid knowledge retrieval, exactly what the agent sees (POST /knowledge/search debug endpoint). */
  async searchKnowledge(workspaceId: string, query: string, limit = 5): Promise<KnowledgeHit[]> {
    let embedding: { embedding: number[]; embeddingModel: string } | null = null;
    try {
      const r = await this.embed(workspaceId, [query]);
      if (r.embeddings[0]) embedding = { embedding: r.embeddings[0], embeddingModel: r.embeddingModel };
    } catch (err) {
      this.opts.logger?.debug({ err: (err as Error).message }, "query embedding unavailable; lexical search only");
    }
    return withWorkspace(this.opts.db, workspaceId, (tx) => searchKnowledge(tx, workspaceId, query, limit, embedding));
  }
}

export function createAiEngine(opts: CreateAiEngineOptions): AiEngine {
  return new AiEngine(opts);
}
