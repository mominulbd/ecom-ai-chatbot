import type { KnowledgeDocument, KnowledgeItem } from "@ecom/contracts";
import type { knowledgeDocuments, knowledgeItems } from "@ecom/db";

type ItemRow = typeof knowledgeItems.$inferSelect;
type DocumentRow = typeof knowledgeDocuments.$inferSelect;

export function toKnowledgeItem(row: ItemRow): KnowledgeItem {
  return {
    id: row.id,
    question: row.question,
    answer: row.answer,
    tags: row.tags,
    isActive: row.isActive,
    embeddingStatus: row.embeddingStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toKnowledgeDocument(row: DocumentRow): KnowledgeDocument {
  return {
    id: row.id,
    title: row.title,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    pageCount: row.pageCount,
    chunkCount: row.chunkCount,
    status: row.status,
    error: row.error,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Opaque keyset cursor over UUIDv7 ids (time-ordered), newest first. */
export function encodeCursor(id: string): string {
  return Buffer.from(id, "utf8").toString("base64url");
}

export function decodeCursor(cursor: string | undefined): string | null {
  if (!cursor) return null;
  try {
    const id = Buffer.from(cursor, "base64url").toString("utf8");
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** Normalizes tags: trimmed, de-duplicated case-insensitively, empty ones dropped. */
export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().replace(/\s+/g, " ");
    if (!tag) continue;
    const k = tag.toLocaleLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(tag);
  }
  return out;
}
