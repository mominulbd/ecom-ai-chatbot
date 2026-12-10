import { Inject, Injectable } from "@nestjs/common";
import { embed, type EmbeddingModel } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { EMBEDDING_DIMENSIONS } from "@ecom/db";
import type { ApiEnv, Logger } from "@ecom/shared";
import { API_ENV, APP_LOGGER } from "../../config/config.module.js";

export interface QueryEmbedding {
  vector: number[];
  tokens: number;
  provider: string;
  model: string;
  latencyMs: number;
}

/**
 * Embeds a single search query with the platform embedding model (AI_EMBEDDING_MODEL, "provider:model").
 * Must be the same model the knowledge.embed worker uses for chunks, otherwise similarity is meaningless;
 * chunks store `embedding_model` and the search only compares against chunks of this model.
 *
 * Returns null when the provider has no API key (dev without keys): search then falls back to trigram only.
 */
@Injectable()
export class KnowledgeEmbedder {
  private readonly model: EmbeddingModel | null;
  readonly provider: string;
  readonly modelId: string;
  /** Value stored in knowledge_chunks.embedding_model by the worker. */
  readonly modelRef: string;

  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {
    const ref = env.AI_EMBEDDING_MODEL;
    const idx = ref.indexOf(":");
    this.provider = idx > 0 ? ref.slice(0, idx) : "openai";
    this.modelId = idx > 0 ? ref.slice(idx + 1) : ref;
    this.modelRef = ref;
    this.model = this.createModel();
  }

  private createModel(): EmbeddingModel | null {
    switch (this.provider) {
      case "openai":
        return this.env.OPENAI_API_KEY ? createOpenAI({ apiKey: this.env.OPENAI_API_KEY }).embeddingModel(this.modelId) : null;
      case "google":
        return this.env.GOOGLE_GENERATIVE_AI_API_KEY
          ? createGoogleGenerativeAI({ apiKey: this.env.GOOGLE_GENERATIVE_AI_API_KEY }).embeddingModel(this.modelId)
          : null;
      default:
        this.log.warn({ provider: this.provider }, "unsupported embedding provider; knowledge search uses trigram only");
        return null;
    }
  }

  get available(): boolean {
    return this.model !== null;
  }

  async embedQuery(text: string, signal?: AbortSignal): Promise<QueryEmbedding | null> {
    if (!this.model) return null;
    const started = performance.now();
    const result = await embed({
      model: this.model,
      value: text,
      maxRetries: 1,
      abortSignal: signal ?? AbortSignal.timeout(Math.min(this.env.AI_REQUEST_TIMEOUT_MS, 10_000)),
      ...(this.provider === "openai" ? { dimensions: EMBEDDING_DIMENSIONS } : {}),
    });
    if (result.embedding.length !== EMBEDDING_DIMENSIONS) {
      this.log.warn({ got: result.embedding.length, expected: EMBEDDING_DIMENSIONS }, "embedding dimension mismatch; vector search skipped");
      return null;
    }
    return {
      vector: result.embedding,
      tokens: result.usage?.tokens ?? 0,
      provider: this.provider,
      model: this.modelId,
      latencyMs: Math.round(performance.now() - started),
    };
  }
}
