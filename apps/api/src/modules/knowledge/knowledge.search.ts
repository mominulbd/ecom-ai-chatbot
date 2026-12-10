import { Inject, Injectable } from "@nestjs/common";
import type { KnowledgeSearchBody, KnowledgeSearchResponse } from "@ecom/contracts";
import { and, desc, eq, gt, isNull, llmUsage, lte, modelPrices, or, sql, type Tx } from "@ecom/db";
import type { Logger } from "@ecom/shared";
import { APP_LOGGER } from "../../config/config.module.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { KnowledgeEmbedder, type QueryEmbedding } from "./knowledge.embedder.js";

/** Candidates per retriever before fusion. */
const CANDIDATES = 20;
/** Reciprocal-rank-fusion constant (standard value). */
const RRF_K = 60;
/** Minimum trigram word-similarity for a lexical hit. */
const TRGM_THRESHOLD = 0.3;

type Hit = {
  key: string;
  kind: "knowledge_item" | "knowledge_chunk";
  id: string;
  sourceTitle: string;
  content: string;
  /** Raw similarity 0..1 from the retriever that found it. */
  score: number;
};

interface ChunkRow {
  id: string;
  item_id: string | null;
  document_id: string | null;
  content: string;
  question: string | null;
  answer: string | null;
  doc_title: string | null;
  score: number | string;
}

interface ItemRow {
  id: string;
  question: string;
  answer: string;
  score: number | string;
}

function rows<T>(result: unknown): T[] {
  return result as T[];
}

function escapeLike(v: string): string {
  return v.replace(/[\\%_]/g, (m) => `\\${m}`);
}

/**
 * "What the AI would see" debug retrieval for the Knowledge page and support.
 * Hybrid search over the tenant's knowledge: pgvector cosine on chunk embeddings + pg_trgm on chunk text and
 * on Q&A items (so freshly added items that are not embedded yet are still found), fused with RRF.
 * Inactive Q&A items are excluded. Every query is workspace-scoped and runs under RLS.
 */
@Injectable()
export class KnowledgeSearchService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly embedder: KnowledgeEmbedder,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {}

  async search(body: KnowledgeSearchBody): Promise<KnowledgeSearchResponse> {
    const ws = this.tenant.workspaceId;
    const query = body.query.trim();

    let embedding: QueryEmbedding | null = null;
    let embedError: string | null = null;
    try {
      embedding = await this.embedder.embedQuery(query);
    } catch (err) {
      embedError = err instanceof Error ? err.message : String(err);
      this.log.warn({ err }, "knowledge search: query embedding failed, using lexical search only");
    }

    return this.tenant.run(async (tx) => {
      const lists: Hit[][] = [];
      if (embedding) lists.push(await this.vectorHits(tx, ws, embedding.vector));
      lists.push(await this.lexicalChunkHits(tx, ws, query));
      lists.push(await this.lexicalItemHits(tx, ws, query));

      if (embedding || embedError) await this.recordUsage(tx, ws, embedding, embedError);

      const fused = new Map<string, { hit: Hit; rrf: number; best: number }>();
      for (const list of lists) {
        list.forEach((hit, rank) => {
          const prev = fused.get(hit.key);
          const add = 1 / (RRF_K + rank + 1);
          if (prev) {
            prev.rrf += add;
            prev.best = Math.max(prev.best, hit.score);
          } else {
            fused.set(hit.key, { hit, rrf: add, best: hit.score });
          }
        });
      }

      const results = [...fused.values()]
        .sort((a, b) => b.rrf - a.rrf)
        .slice(0, body.limit)
        .map(({ hit, best }) => ({
          kind: hit.kind,
          id: hit.id,
          sourceTitle: hit.sourceTitle,
          content: hit.content,
          score: Math.round(Math.max(0, Math.min(1, best)) * 1000) / 1000,
        }));
      return { results };
    });
  }

  private toHit(r: ChunkRow): Hit {
    if (r.item_id) {
      return {
        key: `item:${r.item_id}`,
        kind: "knowledge_item",
        id: r.item_id,
        sourceTitle: r.question ?? "",
        content: r.answer ?? r.content,
        score: Number(r.score),
      };
    }
    return {
      key: `chunk:${r.id}`,
      kind: "knowledge_chunk",
      id: r.id,
      sourceTitle: r.doc_title ?? "",
      content: r.content,
      score: Number(r.score),
    };
  }

  private async vectorHits(tx: Tx, ws: string, vector: number[]): Promise<Hit[]> {
    const literal = `[${vector.join(",")}]`;
    const res = await tx.execute(sql`
      select c.id, c.item_id, c.document_id, c.content, i.question, i.answer, d.title as doc_title,
             1 - (c.embedding <=> ${literal}::vector) as score
      from knowledge_chunks c
      left join knowledge_items i on i.id = c.item_id and i.workspace_id = c.workspace_id
      left join knowledge_documents d on d.id = c.document_id and d.workspace_id = c.workspace_id
      where c.workspace_id = ${ws}
        and c.embedding is not null
        and (c.embedding_model is null or c.embedding_model in (${this.embedder.modelRef}, ${this.embedder.modelId}))
        and (c.item_id is null or i.is_active = true)
        and (c.document_id is null or d.id is not null)
      order by c.embedding <=> ${literal}::vector
      limit ${CANDIDATES}
    `);
    return rows<ChunkRow>(res).map((r) => this.toHit(r));
  }

  private async lexicalChunkHits(tx: Tx, ws: string, query: string): Promise<Hit[]> {
    const like = `%${escapeLike(query)}%`;
    const res = await tx.execute(sql`
      select c.id, c.item_id, c.document_id, c.content, i.question, i.answer, d.title as doc_title,
             greatest(word_similarity(${query}, c.content), case when c.content ilike ${like} then 0.6 else 0 end) as score
      from knowledge_chunks c
      left join knowledge_items i on i.id = c.item_id and i.workspace_id = c.workspace_id
      left join knowledge_documents d on d.id = c.document_id and d.workspace_id = c.workspace_id
      where c.workspace_id = ${ws}
        and (c.item_id is null or i.is_active = true)
        and (c.document_id is null or d.id is not null)
        and (word_similarity(${query}, c.content) >= ${TRGM_THRESHOLD} or c.content ilike ${like})
      order by score desc
      limit ${CANDIDATES}
    `);
    return rows<ChunkRow>(res).map((r) => this.toHit(r));
  }

  private async lexicalItemHits(tx: Tx, ws: string, query: string): Promise<Hit[]> {
    const like = `%${escapeLike(query)}%`;
    const res = await tx.execute(sql`
      select i.id, i.question, i.answer,
             greatest(
               word_similarity(${query}, i.question),
               word_similarity(${query}, i.answer) * 0.9,
               case when i.question ilike ${like} then 0.7 when i.answer ilike ${like} then 0.5 else 0 end
             ) as score
      from knowledge_items i
      where i.workspace_id = ${ws}
        and i.is_active = true
        and (
          word_similarity(${query}, i.question) >= ${TRGM_THRESHOLD}
          or word_similarity(${query}, i.answer) >= ${TRGM_THRESHOLD}
          or i.question ilike ${like}
          or i.answer ilike ${like}
        )
      order by score desc
      limit ${CANDIDATES}
    `);
    return rows<ItemRow>(res).map((r) => ({
      key: `item:${r.id}`,
      kind: "knowledge_item" as const,
      id: r.id,
      sourceTitle: r.question,
      content: r.answer,
      score: Number(r.score),
    }));
  }

  /** Meters the query embedding in llm_usage (cost from the versioned model_prices table). */
  private async recordUsage(tx: Tx, ws: string, embedding: QueryEmbedding | null, error: string | null): Promise<void> {
    const now = new Date();
    const provider = embedding?.provider ?? this.embedder.provider;
    const model = embedding?.model ?? this.embedder.modelId;
    const tokens = embedding?.tokens ?? 0;
    let cost = 0;
    if (tokens > 0) {
      const [price] = await tx
        .select({ input: modelPrices.inputPerMTokUsdMicros })
        .from(modelPrices)
        .where(
          and(
            eq(modelPrices.provider, provider),
            eq(modelPrices.model, model),
            lte(modelPrices.effectiveFrom, now),
            or(isNull(modelPrices.effectiveTo), gt(modelPrices.effectiveTo, now)),
          ),
        )
        .orderBy(desc(modelPrices.effectiveFrom))
        .limit(1);
      if (price) cost = Math.ceil((tokens * price.input) / 1_000_000);
    }
    await tx.insert(llmUsage).values({
      workspaceId: ws,
      purpose: "embed",
      provider,
      model,
      inputTokens: tokens,
      costUsdMicros: cost,
      latencyMs: embedding?.latencyMs ?? null,
      success: embedding !== null,
      error: error ? error.slice(0, 500) : null,
      isReply: false,
    });
  }
}
