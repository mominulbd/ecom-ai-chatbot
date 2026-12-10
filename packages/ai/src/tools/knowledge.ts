import type { KnowledgeSearchResponse } from "@ecom/contracts";
import { sql, type Tx } from "@ecom/db";
import { toVectorLiteral } from "../embeddings.js";
import { rrf } from "./products.js";

export type KnowledgeHit = KnowledgeSearchResponse["results"][number];

type Row = { key: string };

const CHUNK_KEY = sql`case when c.source_type = 'item' then 'item:' || c.item_id::text else 'chunk:' || c.id::text end`;
const CHUNK_VISIBLE = sql`(
  (c.source_type = 'item' and exists (select 1 from knowledge_items i where i.id = c.item_id and i.workspace_id = c.workspace_id and i.is_active))
  or (c.source_type = 'document' and exists (select 1 from knowledge_documents d where d.id = c.document_id and d.workspace_id = c.workspace_id and d.status = 'ready'))
)`;

/**
 * Hybrid knowledge retrieval (research/09 §2.6): pgvector cosine on knowledge_chunks + Postgres FTS + trigram,
 * plus direct lexical search over Q&A items (covers items whose embedding is still pending), fused with RRF.
 * Only active items and ready documents are returned. Scoped by workspace in SQL (RLS is the safety net).
 */
export async function searchKnowledge(
  tx: Tx,
  workspaceId: string,
  query: string,
  limit: number,
  queryEmbedding: { embedding: number[]; embeddingModel: string } | null,
): Promise<KnowledgeHit[]> {
  const q = query.trim();
  if (!q) return [];
  const lists: string[][] = [];

  if (queryEmbedding) {
    const rows = (await tx.execute(sql`
      select ${CHUNK_KEY} as key
      from knowledge_chunks c
      where c.workspace_id = ${workspaceId} and c.embedding is not null and c.embedding_model = ${queryEmbedding.embeddingModel}
        and ${CHUNK_VISIBLE}
      order by c.embedding <=> ${toVectorLiteral(queryEmbedding.embedding)}::vector
      limit 30
    `)) as unknown as Row[];
    lists.push(rows.map((r) => r.key));
  }

  const ftsRows = (await tx.execute(sql`
    select ${CHUNK_KEY} as key
    from knowledge_chunks c
    where c.workspace_id = ${workspaceId} and ${CHUNK_VISIBLE}
      and to_tsvector('simple', c.content) @@ websearch_to_tsquery('simple', ${q})
    order by ts_rank(to_tsvector('simple', c.content), websearch_to_tsquery('simple', ${q})) desc
    limit 30
  `)) as unknown as Row[];
  lists.push(ftsRows.map((r) => r.key));

  const trgmRows = (await tx.execute(sql`
    select ${CHUNK_KEY} as key
    from knowledge_chunks c
    where c.workspace_id = ${workspaceId} and ${CHUNK_VISIBLE} and word_similarity(${q}, c.content) > 0.3
    order by word_similarity(${q}, c.content) desc
    limit 30
  `)) as unknown as Row[];
  lists.push(trgmRows.map((r) => r.key));

  const itemRows = (await tx.execute(sql`
    select 'item:' || i.id::text as key
    from knowledge_items i
    where i.workspace_id = ${workspaceId} and i.is_active
      and (
        greatest(similarity(i.question, ${q}), word_similarity(${q}, i.question)) > 0.3
        or to_tsvector('simple', i.question || ' ' || i.answer || ' ' || array_to_string(i.tags, ' ')) @@ websearch_to_tsquery('simple', ${q})
      )
    order by greatest(similarity(i.question, ${q}), word_similarity(${q}, i.question)) desc
    limit 30
  `)) as unknown as Row[];
  lists.push(itemRows.map((r) => r.key));

  const fused = rrf(lists).slice(0, Math.min(Math.max(limit, 1), 20));
  if (!fused.length) return [];

  const itemIds = fused.filter((f) => f.id.startsWith("item:")).map((f) => f.id.slice(5));
  const chunkIds = fused.filter((f) => f.id.startsWith("chunk:")).map((f) => f.id.slice(6));

  const items = itemIds.length
    ? ((await tx.execute(sql`
        select i.id::text as id, i.question, i.answer from knowledge_items i
        where i.workspace_id = ${workspaceId} and i.id in (${sql.join(itemIds.map((id) => sql`${id}::uuid`), sql`, `)})
      `)) as unknown as Array<{ id: string; question: string; answer: string }>)
    : [];
  const chunks = chunkIds.length
    ? ((await tx.execute(sql`
        select c.id::text as id, c.content, d.title from knowledge_chunks c
        join knowledge_documents d on d.id = c.document_id
        where c.workspace_id = ${workspaceId} and c.id in (${sql.join(chunkIds.map((id) => sql`${id}::uuid`), sql`, `)})
      `)) as unknown as Array<{ id: string; content: string; title: string }>)
    : [];

  const itemById = new Map(items.map((i) => [i.id, i]));
  const chunkById = new Map(chunks.map((c) => [c.id, c]));
  const out: KnowledgeHit[] = [];
  for (const f of fused) {
    if (f.id.startsWith("item:")) {
      const it = itemById.get(f.id.slice(5));
      if (it) out.push({ kind: "knowledge_item", id: it.id, sourceTitle: it.question, content: `Q: ${it.question}\nA: ${it.answer}`.slice(0, 1500), score: f.score });
    } else {
      const ch = chunkById.get(f.id.slice(6));
      if (ch) out.push({ kind: "knowledge_chunk", id: ch.id, sourceTitle: ch.title, content: ch.content.slice(0, 1500), score: f.score });
    }
  }
  return out;
}
