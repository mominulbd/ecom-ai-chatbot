/**
 * knowledge.embed: (re)build RAG chunks for a Q&A item or a PDF document, or delete them.
 * Each target is rebuilt atomically (delete + insert in one tenant transaction) under an advisory lock, so a burst of
 * edits converges on the latest content.
 */
import { UnrecoverableError, type Job } from "bullmq";
import { extractText, getDocumentProxy } from "unpdf";
import { KnowledgeEmbedJob } from "@ecom/contracts";
import { and, EMBEDDING_DIMENSIONS, eq, isNull, knowledgeChunks, knowledgeDocuments, knowledgeItems, mediaAssets, products, productVariants, sql, withWorkspace, type Tx } from "@ecom/db";
import type { WorkerContext } from "../context.js";
import { chunkPages, estimateTokens, qaChunkContent, type Chunk } from "../domain/chunk.js";

const EMBED_BATCH = 64;
/** Upper bound on chunks per document (≈ 300 pages of dense text). */
const MAX_DOC_CHUNKS = 2_000;
const MAX_PDF_BYTES = 20 * 1024 * 1024;

async function lockTarget(tx: Tx, key: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`kb:${key}`}, 0))`);
}

export function createKnowledgeProcessor(ctx: WorkerContext) {
  async function embedAll(ws: string, texts: string[]): Promise<{ vectors: number[][]; model: string }> {
    const vectors: number[][] = [];
    let model = "";
    for (let i = 0; i < texts.length; i += EMBED_BATCH) {
      const batch = texts.slice(i, i + EMBED_BATCH);
      const res = await ctx.ai.embed({ workspaceId: ws, texts: batch });
      if (res.embeddings.length !== batch.length) throw new Error(`embedding count mismatch (${res.embeddings.length}/${batch.length})`);
      for (const v of res.embeddings) {
        if (v.length !== EMBEDDING_DIMENSIONS) throw new UnrecoverableError(`embedding has ${v.length} dims, expected ${EMBEDDING_DIMENSIONS}`);
        vectors.push(v);
      }
      model = res.model;
    }
    return { vectors, model };
  }

  async function embedItem(job: Job, ws: string, itemId: string): Promise<string> {
    const [item] = await withWorkspace(ctx.db, ws, (tx) =>
      tx.select().from(knowledgeItems).where(and(eq(knowledgeItems.workspaceId, ws), eq(knowledgeItems.id, itemId))).limit(1),
    );
    if (!item) return "skipped:missing";

    if (!item.isActive) {
      await withWorkspace(ctx.db, ws, async (tx) => {
        await lockTarget(tx, itemId);
        await tx.delete(knowledgeChunks).where(and(eq(knowledgeChunks.workspaceId, ws), eq(knowledgeChunks.itemId, itemId)));
        await tx.update(knowledgeItems).set({ embeddingStatus: "ready" }).where(and(eq(knowledgeItems.workspaceId, ws), eq(knowledgeItems.id, itemId)));
      });
      return "inactive";
    }

    const content = qaChunkContent(item.question, item.answer);
    try {
      const { vectors, model } = await embedAll(ws, [content]);
      await withWorkspace(ctx.db, ws, async (tx) => {
        await lockTarget(tx, itemId);
        // Skip if the item changed after we read it: the newer job will rebuild.
        const [fresh] = await tx
          .select({ updatedAt: knowledgeItems.updatedAt })
          .from(knowledgeItems)
          .where(and(eq(knowledgeItems.workspaceId, ws), eq(knowledgeItems.id, itemId)))
          .limit(1);
        if (!fresh || fresh.updatedAt.getTime() !== item.updatedAt.getTime()) return;
        await tx.delete(knowledgeChunks).where(and(eq(knowledgeChunks.workspaceId, ws), eq(knowledgeChunks.itemId, itemId)));
        await tx.insert(knowledgeChunks).values({
          workspaceId: ws,
          sourceType: "item",
          itemId,
          chunkIndex: 0,
          content,
          tokenCount: estimateTokens(content),
          embedding: vectors[0]!,
          embeddingModel: model,
          metadata: { tags: item.tags },
        });
        await tx.update(knowledgeItems).set({ embeddingStatus: "ready" }).where(and(eq(knowledgeItems.workspaceId, ws), eq(knowledgeItems.id, itemId)));
      });
      return "ready";
    } catch (err) {
      if (isFinal(job, err)) {
        await withWorkspace(ctx.db, ws, (tx) =>
          tx.update(knowledgeItems).set({ embeddingStatus: "failed" }).where(and(eq(knowledgeItems.workspaceId, ws), eq(knowledgeItems.id, itemId))),
        );
      }
      throw err;
    }
  }

  async function embedDocument(job: Job, ws: string, documentId: string): Promise<string> {
    const loaded = await withWorkspace(ctx.db, ws, async (tx) => {
      const [doc] = await tx.select().from(knowledgeDocuments).where(and(eq(knowledgeDocuments.workspaceId, ws), eq(knowledgeDocuments.id, documentId))).limit(1);
      if (!doc) return null;
      const [asset] = doc.mediaAssetId
        ? await tx.select().from(mediaAssets).where(and(eq(mediaAssets.workspaceId, ws), eq(mediaAssets.id, doc.mediaAssetId))).limit(1)
        : [];
      await tx
        .update(knowledgeDocuments)
        .set({ status: "processing", error: null, updatedAt: new Date() })
        .where(and(eq(knowledgeDocuments.workspaceId, ws), eq(knowledgeDocuments.id, documentId)));
      return { doc, asset: asset ?? null };
    });
    if (!loaded) return "skipped:missing";
    const { doc, asset } = loaded;

    try {
      if (!asset) throw new UnrecoverableError("document file missing");
      if (asset.sizeBytes > MAX_PDF_BYTES) throw new UnrecoverableError("document_too_large");
      const isPdf = doc.mimeType === "application/pdf" || asset.mimeType === "application/pdf";
      const bytes = await ctx.storage.get(asset.storageKey, asset.bucket, MAX_PDF_BYTES);

      let pages: string[];
      if (isPdf) {
        const pdf = await getDocumentProxy(new Uint8Array(bytes));
        const { text } = await extractText(pdf, { mergePages: false });
        pages = Array.isArray(text) ? text : [text];
      } else if (doc.mimeType.startsWith("text/")) {
        pages = [bytes.toString("utf8")];
      } else {
        throw new UnrecoverableError(`unsupported_document_type:${doc.mimeType}`);
      }

      const chunks: Chunk[] = chunkPages(pages).slice(0, MAX_DOC_CHUNKS);
      if (chunks.length === 0) throw new UnrecoverableError("no_text_extracted");
      const { vectors, model } = await embedAll(ws, chunks.map((c) => c.content));

      await withWorkspace(ctx.db, ws, async (tx) => {
        await lockTarget(tx, documentId);
        await tx.delete(knowledgeChunks).where(and(eq(knowledgeChunks.workspaceId, ws), eq(knowledgeChunks.documentId, documentId)));
        for (let i = 0; i < chunks.length; i += 200) {
          await tx.insert(knowledgeChunks).values(
            chunks.slice(i, i + 200).map((c, j) => ({
              workspaceId: ws,
              sourceType: "document" as const,
              documentId,
              chunkIndex: c.index,
              content: c.content,
              tokenCount: c.tokenCount,
              embedding: vectors[i + j]!,
              embeddingModel: model,
              metadata: { ...c.metadata, title: doc.title },
            })),
          );
        }
        await tx
          .update(knowledgeDocuments)
          .set({ status: "ready", pageCount: pages.length, chunkCount: chunks.length, error: null, updatedAt: new Date() })
          .where(and(eq(knowledgeDocuments.workspaceId, ws), eq(knowledgeDocuments.id, documentId)));
      });
      return "ready";
    } catch (err) {
      if (isFinal(job, err)) {
        await withWorkspace(ctx.db, ws, (tx) =>
          tx
            .update(knowledgeDocuments)
            .set({ status: "failed", error: (err as Error).message.slice(0, 500), updatedAt: new Date() })
            .where(and(eq(knowledgeDocuments.workspaceId, ws), eq(knowledgeDocuments.id, documentId))),
        );
      }
      throw err;
    }
  }

  /** Embeds catalog text into products.embedding (used by the AI's search_products vector branch). */
  async function embedProduct(ws: string, productId: string): Promise<string> {
    const loaded = await withWorkspace(ctx.db, ws, async (tx) => {
      const [p] = await tx
        .select()
        .from(products)
        .where(and(eq(products.workspaceId, ws), eq(products.id, productId), isNull(products.deletedAt)))
        .limit(1);
      if (!p) return null;
      const variants = await tx
        .select({ title: productVariants.title, options: productVariants.options, sku: productVariants.sku })
        .from(productVariants)
        .where(and(eq(productVariants.workspaceId, ws), eq(productVariants.productId, productId)));
      return { p, variants };
    });
    if (!loaded) return "skipped:missing";
    const { p, variants } = loaded;
    const variantText = variants
      .map((v) => [v.title !== "Default" ? v.title : null, ...Object.values(v.options ?? {})].filter(Boolean).join(" "))
      .filter(Boolean)
      .join(", ");
    const text = [p.name, p.category, p.tags.join(" "), variantText, p.description].filter((x) => x && String(x).trim()).join("\n").slice(0, 8_000);
    const { vectors, model } = await embedAll(ws, [text]);
    const vector = vectors[0];
    if (!vector) return "skipped:empty";
    await withWorkspace(ctx.db, ws, async (tx) => {
      await lockTarget(tx, `product:${productId}`);
      // updated_at is left alone on purpose: embeddings are derived data, not a product edit.
      await tx
        .update(products)
        .set({ embedding: vector, embeddingModel: model })
        .where(and(eq(products.workspaceId, ws), eq(products.id, productId)));
    });
    return "ready";
  }

  return async function processKnowledge(job: Job): Promise<{ status: string }> {
    const data = KnowledgeEmbedJob.parse(job.data);
    const ws = data.workspaceId;
    const t = data.target;
    switch (t.kind) {
      case "item":
        return { status: await embedItem(job, ws, t.itemId) };
      case "document":
        return { status: await embedDocument(job, ws, t.documentId) };
      case "delete_item":
        await withWorkspace(ctx.db, ws, async (tx) => {
          await lockTarget(tx, t.itemId);
          await tx.delete(knowledgeChunks).where(and(eq(knowledgeChunks.workspaceId, ws), eq(knowledgeChunks.itemId, t.itemId)));
        });
        return { status: "deleted" };
      case "delete_document":
        await withWorkspace(ctx.db, ws, async (tx) => {
          await lockTarget(tx, t.documentId);
          await tx.delete(knowledgeChunks).where(and(eq(knowledgeChunks.workspaceId, ws), eq(knowledgeChunks.documentId, t.documentId)));
        });
        return { status: "deleted" };
      case "product":
        return { status: await embedProduct(ws, t.productId) };
      case "delete_product":
        await withWorkspace(ctx.db, ws, (tx) =>
          tx
            .update(products)
            .set({ embedding: null, embeddingModel: null })
            .where(and(eq(products.workspaceId, ws), eq(products.id, t.productId))),
        );
        return { status: "deleted" };
    }
  };
}

function isFinal(job: Job, err: unknown): boolean {
  return err instanceof UnrecoverableError || job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
}
