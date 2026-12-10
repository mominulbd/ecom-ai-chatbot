import { embedMany } from "ai";
import { EMBEDDING_DIMENSIONS } from "@ecom/db";
import { specKey } from "./config.js";
import { errorMessage } from "./errors.js";
import type { LLMGateway } from "./gateway.js";
import type { UsageSink } from "./usage.js";

export interface EmbedResult {
  embeddings: number[][];
  /** Value to store in knowledge_chunks.embedding_model (e.g. "openai:text-embedding-3-small"). */
  embeddingModel: string;
  inputTokens: number;
}

const MAX_BATCH = 96;
const MAX_CHARS = 8_000;

/**
 * Embeds texts with AI_EMBEDDING_MODEL (default openai:text-embedding-3-small, 1536 dims to match
 * knowledge_chunks.embedding). Usage is metered as purpose "embed".
 */
export async function embedTexts(
  gateway: LLMGateway,
  texts: string[],
  ctx: { workspaceId: string; sink: UsageSink; conversationId?: string | null; signal?: AbortSignal },
): Promise<EmbedResult> {
  const spec = gateway.policy.embedding;
  const embeddingModel = specKey(spec);
  if (!texts.length) return { embeddings: [], embeddingModel, inputTokens: 0 };
  if (!gateway.providers.hasKey(spec.provider)) throw new Error(`No API key configured for embedding provider "${spec.provider}"`);

  const model = gateway.providers.embeddingModel(spec);
  const embeddings: number[][] = [];
  let inputTokens = 0;
  for (let i = 0; i < texts.length; i += MAX_BATCH) {
    const batch = texts.slice(i, i + MAX_BATCH).map((t) => t.slice(0, MAX_CHARS));
    const started = performance.now();
    try {
      const res = await embedMany({
        model,
        values: batch,
        maxRetries: 2,
        ...(spec.provider === "openai" ? { providerOptions: { openai: { dimensions: EMBEDDING_DIMENSIONS } } } : {}),
        ...(spec.provider === "google" ? { providerOptions: { google: { outputDimensionality: EMBEDDING_DIMENSIONS } } } : {}),
        ...(ctx.signal ? { abortSignal: ctx.signal } : {}),
      });
      for (const e of res.embeddings) {
        if (e.length !== EMBEDDING_DIMENSIONS) throw new Error(`Embedding has ${e.length} dimensions, expected ${EMBEDDING_DIMENSIONS}`);
        embeddings.push(e);
      }
      const tokens = res.usage?.tokens ?? 0;
      inputTokens += tokens;
      await ctx.sink.record({
        workspaceId: ctx.workspaceId,
        conversationId: ctx.conversationId ?? null,
        purpose: "embed",
        provider: spec.provider,
        model: spec.model,
        inputTokens: tokens,
        outputTokens: 0,
        cachedInputTokens: 0,
        audioSeconds: 0,
        latencyMs: Math.round(performance.now() - started),
        success: true,
      });
    } catch (err) {
      await ctx.sink.record({
        workspaceId: ctx.workspaceId,
        conversationId: ctx.conversationId ?? null,
        purpose: "embed",
        provider: spec.provider,
        model: spec.model,
        inputTokens: 0,
        outputTokens: 0,
        cachedInputTokens: 0,
        audioSeconds: 0,
        latencyMs: Math.round(performance.now() - started),
        success: false,
        error: errorMessage(err),
      });
      throw err;
    }
  }
  return { embeddings, embeddingModel, inputTokens };
}

/** pgvector literal for a query parameter: '[0.1,0.2,...]'. */
export function toVectorLiteral(v: number[]): string {
  return `[${v.map((x) => (Number.isFinite(x) ? x : 0)).join(",")}]`;
}
