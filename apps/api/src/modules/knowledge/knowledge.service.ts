import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type {
  CreateKnowledgeDocumentBody,
  CreateKnowledgeItemBody,
  KnowledgeDocument,
  KnowledgeDocumentsResponse,
  KnowledgeEmbedJob,
  KnowledgeItem,
  KnowledgeItemListQuery,
  KnowledgeItemPage,
  OkResponse,
  UpdateKnowledgeItemBody,
} from "@ecom/contracts";
import { and, count, desc, eq, ilike, knowledgeDocuments, knowledgeItems, lt, mediaAssets, or, type Tx } from "@ecom/db";
import { AppError, uuidv7, type Logger } from "@ecom/shared";
import { APP_LOGGER } from "../../config/config.module.js";
import { QueueService } from "../../queue/queue.module.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { clip, writeAudit } from "./knowledge.audit.js";
import { decodeCursor, encodeCursor, normalizeTags, toKnowledgeDocument, toKnowledgeItem } from "./knowledge.mappers.js";
import { KnowledgeStorage } from "./knowledge.storage.js";

/** Max PDF size accepted for knowledge (bytes). Mirrored in the web FileDrop. */
export const KNOWLEDGE_PDF_MAX_BYTES = 20 * 1024 * 1024;
/** Hard cap on documents per workspace (abuse guard; plan limits are enforced on top later). */
export const KNOWLEDGE_MAX_DOCUMENTS = 50;
/** Hard cap on Q&A items per workspace. */
export const KNOWLEDGE_MAX_ITEMS = 2000;

const PDF_MIME = "application/pdf";

export interface UploadedPdf {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  title?: string | undefined;
}

function escapeLike(v: string): string {
  return v.replace(/[\\%_]/g, (m) => `\\${m}`);
}

function titleFromFileName(fileName: string): string {
  const base = fileName.replace(/\.pdf$/i, "").replace(/[_]+/g, " ").trim();
  return (base || "PDF").slice(0, 200);
}

function isPdf(buffer: Buffer): boolean {
  // "%PDF-" may be preceded by a few junk bytes in some generators; the spec allows it within the first 1 KB.
  const head = buffer.subarray(0, 1024).toString("latin1");
  return head.includes("%PDF-");
}

@Injectable()
export class KnowledgeService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly queues: QueueService,
    private readonly storage: KnowledgeStorage,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {}

  /* ---------------------------------- Q&A ---------------------------------- */

  async listItems(q: KnowledgeItemListQuery): Promise<KnowledgeItemPage> {
    const ws = this.tenant.workspaceId;
    const cursorId = decodeCursor(q.cursor);
    const rowsPlusOne = await this.tenant.run((tx) => {
      const conds = [eq(knowledgeItems.workspaceId, ws)];
      if (cursorId) conds.push(lt(knowledgeItems.id, cursorId));
      if (q.q) {
        const like = `%${escapeLike(q.q)}%`;
        const match = or(ilike(knowledgeItems.question, like), ilike(knowledgeItems.answer, like));
        if (match) conds.push(match);
      }
      return tx
        .select()
        .from(knowledgeItems)
        .where(and(...conds))
        .orderBy(desc(knowledgeItems.id))
        .limit(q.limit + 1);
    });
    const hasMore = rowsPlusOne.length > q.limit;
    const items = (hasMore ? rowsPlusOne.slice(0, q.limit) : rowsPlusOne).map(toKnowledgeItem);
    const last = items[items.length - 1];
    return { items, nextCursor: hasMore && last ? encodeCursor(last.id) : null };
  }

  async createItem(body: CreateKnowledgeItemBody): Promise<KnowledgeItem> {
    const ws = this.tenant.workspaceId;
    const userId = this.tenant.userId;
    const row = await this.tenant.run(async (tx) => {
      const [total] = await tx.select({ n: count() }).from(knowledgeItems).where(eq(knowledgeItems.workspaceId, ws));
      if ((total?.n ?? 0) >= KNOWLEDGE_MAX_ITEMS) {
        throw AppError.conflict(`A workspace can have at most ${KNOWLEDGE_MAX_ITEMS} Q&A items`, { limit: KNOWLEDGE_MAX_ITEMS });
      }
      const [created] = await tx
        .insert(knowledgeItems)
        .values({
          workspaceId: ws,
          question: body.question,
          answer: body.answer,
          tags: normalizeTags(body.tags),
          isActive: body.isActive,
          embeddingStatus: "pending",
          createdBy: this.tenant.impersonationId ? null : userId,
        })
        .returning();
      if (!created) throw new AppError("INTERNAL", "Insert returned no row");
      await writeAudit(tx, this.tenant, {
        action: "knowledge.item_created",
        targetType: "knowledge_item",
        targetId: created.id,
        diff: { question: clip(created.question), isActive: created.isActive },
      });
      return created;
    });

    if (row.isActive) return toKnowledgeItem(await this.enqueueItem(row, "item"));
    return toKnowledgeItem(row);
  }

  async updateItem(itemId: string, body: UpdateKnowledgeItemBody): Promise<KnowledgeItem> {
    const ws = this.tenant.workspaceId;
    const result = await this.tenant.run(async (tx) => {
      const [current] = await tx
        .select()
        .from(knowledgeItems)
        .where(and(eq(knowledgeItems.workspaceId, ws), eq(knowledgeItems.id, itemId)))
        .for("update")
        .limit(1);
      if (!current) throw AppError.notFound("Knowledge item", itemId);

      const next = {
        question: body.question ?? current.question,
        answer: body.answer ?? current.answer,
        tags: body.tags !== undefined ? normalizeTags(body.tags) : current.tags,
        isActive: body.isActive ?? current.isActive,
      };
      const contentChanged =
        next.question !== current.question || next.answer !== current.answer || next.tags.join("\u0001") !== current.tags.join("\u0001");
      const activated = next.isActive && !current.isActive;
      const deactivated = !next.isActive && current.isActive;
      // Re-embed on content change, on re-activation, or to retry a failed embedding.
      const reembed = next.isActive && (contentChanged || activated || current.embeddingStatus === "failed");

      const [updated] = await tx
        .update(knowledgeItems)
        .set({ ...next, ...(reembed ? { embeddingStatus: "pending" as const } : {}), updatedAt: new Date() })
        .where(and(eq(knowledgeItems.workspaceId, ws), eq(knowledgeItems.id, itemId)))
        .returning();
      if (!updated) throw AppError.notFound("Knowledge item", itemId);

      const diff: Record<string, unknown> = {};
      if (next.question !== current.question) diff.question = { from: clip(current.question), to: clip(next.question) };
      if (next.answer !== current.answer) diff.answer = { changed: true };
      if (next.tags.join("\u0001") !== current.tags.join("\u0001")) diff.tags = { from: current.tags, to: next.tags };
      if (next.isActive !== current.isActive) diff.isActive = { from: current.isActive, to: next.isActive };
      if (Object.keys(diff).length > 0) {
        await writeAudit(tx, this.tenant, { action: "knowledge.item_updated", targetType: "knowledge_item", targetId: itemId, diff });
      }
      return { updated, reembed, deactivated };
    });

    if (result.reembed) return toKnowledgeItem(await this.enqueueItem(result.updated, "item"));
    if (result.deactivated) await this.enqueueItem(result.updated, "delete_item");
    return toKnowledgeItem(result.updated);
  }

  async deleteItem(itemId: string): Promise<OkResponse> {
    const ws = this.tenant.workspaceId;
    await this.tenant.run(async (tx) => {
      // knowledge_chunks rows of this item are removed by ON DELETE CASCADE.
      const [deleted] = await tx
        .delete(knowledgeItems)
        .where(and(eq(knowledgeItems.workspaceId, ws), eq(knowledgeItems.id, itemId)))
        .returning({ id: knowledgeItems.id, question: knowledgeItems.question });
      if (!deleted) throw AppError.notFound("Knowledge item", itemId);
      await writeAudit(tx, this.tenant, {
        action: "knowledge.item_deleted",
        targetType: "knowledge_item",
        targetId: itemId,
        diff: { question: clip(deleted.question) },
      });
    });
    return { ok: true };
  }

  /**
   * Enqueues knowledge.embed for an item. The job id includes the row version so a re-edit within the
   * completed-job retention window is not deduplicated away. On queue failure the item is marked failed
   * (the UI offers "retry", which PATCHes the item and re-enqueues).
   */
  private async enqueueItem(row: typeof knowledgeItems.$inferSelect, kind: "item" | "delete_item"): Promise<typeof knowledgeItems.$inferSelect> {
    const ws = this.tenant.workspaceId;
    const job: KnowledgeEmbedJob = { workspaceId: ws, target: { kind, itemId: row.id } };
    try {
      await this.queues.add("knowledge.embed", job, { jobId: `embed-${kind}-${row.id}-${row.updatedAt.getTime()}` });
      return row;
    } catch (err) {
      this.log.error({ err, itemId: row.id, kind }, "failed to enqueue knowledge.embed for item");
      if (kind === "delete_item") return row;
      const [failed] = await this.tenant.run((tx) =>
        tx
          .update(knowledgeItems)
          .set({ embeddingStatus: "failed" })
          .where(and(eq(knowledgeItems.workspaceId, ws), eq(knowledgeItems.id, row.id)))
          .returning(),
      );
      return failed ?? row;
    }
  }

  /* -------------------------------- Documents ------------------------------- */

  async listDocuments(): Promise<KnowledgeDocumentsResponse> {
    const ws = this.tenant.workspaceId;
    const docs = await this.tenant.run((tx) =>
      tx
        .select()
        .from(knowledgeDocuments)
        .where(eq(knowledgeDocuments.workspaceId, ws))
        .orderBy(desc(knowledgeDocuments.createdAt), desc(knowledgeDocuments.id))
        .limit(KNOWLEDGE_MAX_DOCUMENTS * 2),
    );
    return { items: docs.map(toKnowledgeDocument) };
  }

  private async assertDocumentCapacity(tx: Tx, ws: string): Promise<void> {
    const [total] = await tx.select({ n: count() }).from(knowledgeDocuments).where(eq(knowledgeDocuments.workspaceId, ws));
    if ((total?.n ?? 0) >= KNOWLEDGE_MAX_DOCUMENTS) {
      throw AppError.conflict(`A workspace can have at most ${KNOWLEDGE_MAX_DOCUMENTS} documents`, { limit: KNOWLEDGE_MAX_DOCUMENTS });
    }
  }

  /** Multipart path: the API stores the PDF in S3/R2 itself, then queues parsing + embedding. */
  async createDocumentFromUpload(file: UploadedPdf): Promise<KnowledgeDocument> {
    const ws = this.tenant.workspaceId;
    const userId = this.tenant.impersonationId ? null : this.tenant.userId;

    const mime = file.mimeType.toLowerCase();
    const looksPdf = mime === PDF_MIME || mime === "application/x-pdf" || file.fileName.toLowerCase().endsWith(".pdf");
    if (!looksPdf || !isPdf(file.buffer)) {
      throw new AppError("UNSUPPORTED_MEDIA_TYPE", "Only PDF files are supported", { details: { accepted: [PDF_MIME] } });
    }
    if (file.buffer.byteLength === 0) throw AppError.badRequest("The file is empty");
    if (file.buffer.byteLength > KNOWLEDGE_PDF_MAX_BYTES) {
      throw new AppError("PAYLOAD_TOO_LARGE", "PDF is too large", { details: { maxBytes: KNOWLEDGE_PDF_MAX_BYTES } });
    }

    // Fail fast on capacity before uploading anything.
    await this.tenant.run((tx) => this.assertDocumentCapacity(tx, ws));

    const documentId = uuidv7();
    const key = KnowledgeStorage.documentKey(ws, documentId, file.fileName);
    const sha256 = createHash("sha256").update(file.buffer).digest("hex");
    try {
      await this.storage.put(key, file.buffer, PDF_MIME, sha256);
    } catch (err) {
      this.log.error({ err, documentId }, "knowledge PDF upload to object storage failed");
      throw new AppError("SERVICE_UNAVAILABLE", "File storage is unavailable", { cause: err });
    }

    const title = file.title?.trim() ? file.title.trim().slice(0, 200) : titleFromFileName(file.fileName);
    let doc: typeof knowledgeDocuments.$inferSelect;
    try {
      doc = await this.tenant.run(async (tx) => {
        await this.assertDocumentCapacity(tx, ws);
        const [asset] = await tx
          .insert(mediaAssets)
          .values({
            workspaceId: ws,
            kind: "file",
            purpose: "knowledge_document",
            bucket: this.storage.bucket,
            storageKey: key,
            fileName: file.fileName.slice(0, 255),
            mimeType: PDF_MIME,
            sizeBytes: file.buffer.byteLength,
            checksumSha256: sha256,
            status: "ready",
            createdBy: userId,
          })
          .returning({ id: mediaAssets.id });
        if (!asset) throw new AppError("INTERNAL", "Media insert returned no row");
        const [created] = await tx
          .insert(knowledgeDocuments)
          .values({
            id: documentId,
            workspaceId: ws,
            title,
            mediaAssetId: asset.id,
            fileName: file.fileName.slice(0, 255),
            mimeType: PDF_MIME,
            sizeBytes: file.buffer.byteLength,
            status: "uploaded",
            createdBy: userId,
          })
          .returning();
        if (!created) throw new AppError("INTERNAL", "Document insert returned no row");
        await writeAudit(tx, this.tenant, {
          action: "knowledge.document_uploaded",
          targetType: "knowledge_document",
          targetId: created.id,
          diff: { title: created.title, fileName: created.fileName, sizeBytes: created.sizeBytes },
        });
        return created;
      });
    } catch (err) {
      await this.storage.delete(this.storage.bucket, key).catch((e: unknown) => this.log.warn({ err: e, key }, "orphan cleanup failed"));
      throw err;
    }

    return toKnowledgeDocument(await this.enqueueDocument(doc));
  }

  /** JSON path: the browser already uploaded the PDF via POST /media/uploads (purpose knowledge_document). */
  async createDocumentFromMedia(body: CreateKnowledgeDocumentBody): Promise<KnowledgeDocument> {
    const ws = this.tenant.workspaceId;
    const userId = this.tenant.impersonationId ? null : this.tenant.userId;
    const doc = await this.tenant.run(async (tx) => {
      const [asset] = await tx
        .select()
        .from(mediaAssets)
        .where(and(eq(mediaAssets.workspaceId, ws), eq(mediaAssets.id, body.mediaAssetId)))
        .limit(1);
      if (!asset) throw AppError.notFound("Media asset", body.mediaAssetId);
      if (asset.purpose !== "knowledge_document") throw AppError.badRequest("Media asset was not uploaded for knowledge", { purpose: asset.purpose });
      if (asset.status !== "ready") throw new AppError("PRECONDITION_FAILED", "Upload is not complete yet");
      if (asset.mimeType.toLowerCase() !== PDF_MIME) {
        throw new AppError("UNSUPPORTED_MEDIA_TYPE", "Only PDF files are supported", { details: { accepted: [PDF_MIME] } });
      }
      if (asset.sizeBytes > KNOWLEDGE_PDF_MAX_BYTES) {
        throw new AppError("PAYLOAD_TOO_LARGE", "PDF is too large", { details: { maxBytes: KNOWLEDGE_PDF_MAX_BYTES } });
      }
      const [existing] = await tx
        .select({ id: knowledgeDocuments.id })
        .from(knowledgeDocuments)
        .where(and(eq(knowledgeDocuments.workspaceId, ws), eq(knowledgeDocuments.mediaAssetId, asset.id)))
        .limit(1);
      if (existing) throw AppError.conflict("This file is already in the knowledge base", { documentId: existing.id });
      await this.assertDocumentCapacity(tx, ws);

      const fileName = asset.fileName ?? "document.pdf";
      const [created] = await tx
        .insert(knowledgeDocuments)
        .values({
          workspaceId: ws,
          title: body.title ?? titleFromFileName(fileName),
          mediaAssetId: asset.id,
          fileName,
          mimeType: PDF_MIME,
          sizeBytes: asset.sizeBytes,
          status: "uploaded",
          createdBy: userId,
        })
        .returning();
      if (!created) throw new AppError("INTERNAL", "Document insert returned no row");
      await writeAudit(tx, this.tenant, {
        action: "knowledge.document_uploaded",
        targetType: "knowledge_document",
        targetId: created.id,
        diff: { title: created.title, fileName: created.fileName, sizeBytes: created.sizeBytes },
      });
      return created;
    });
    return toKnowledgeDocument(await this.enqueueDocument(doc));
  }

  async deleteDocument(documentId: string): Promise<OkResponse> {
    const ws = this.tenant.workspaceId;
    const removed = await this.tenant.run(async (tx) => {
      const [doc] = await tx
        .delete(knowledgeDocuments)
        .where(and(eq(knowledgeDocuments.workspaceId, ws), eq(knowledgeDocuments.id, documentId)))
        .returning();
      if (!doc) throw AppError.notFound("Knowledge document", documentId);
      let object: { bucket: string; storageKey: string } | null = null;
      if (doc.mediaAssetId) {
        const [asset] = await tx
          .delete(mediaAssets)
          .where(and(eq(mediaAssets.workspaceId, ws), eq(mediaAssets.id, doc.mediaAssetId)))
          .returning({ bucket: mediaAssets.bucket, storageKey: mediaAssets.storageKey });
        object = asset ?? null;
      }
      await writeAudit(tx, this.tenant, {
        action: "knowledge.document_deleted",
        targetType: "knowledge_document",
        targetId: documentId,
        diff: { title: doc.title, fileName: doc.fileName },
      });
      return object;
    });

    // Chunks are gone via ON DELETE CASCADE; the job lets a worker that is mid-processing drop late writes.
    await this.queues
      .add("knowledge.embed", { workspaceId: ws, target: { kind: "delete_document", documentId } }, { jobId: `embed-delete_document-${documentId}` })
      .catch((err: unknown) => this.log.warn({ err, documentId }, "failed to enqueue delete_document"));
    if (removed) {
      await this.storage
        .delete(removed.bucket, removed.storageKey)
        .catch((err: unknown) => this.log.warn({ err, documentId, key: removed.storageKey }, "failed to delete knowledge object from storage"));
    }
    return { ok: true };
  }

  async reprocessDocument(documentId: string): Promise<KnowledgeDocument> {
    const ws = this.tenant.workspaceId;
    const doc = await this.tenant.run(async (tx) => {
      const [current] = await tx
        .select()
        .from(knowledgeDocuments)
        .where(and(eq(knowledgeDocuments.workspaceId, ws), eq(knowledgeDocuments.id, documentId)))
        .for("update")
        .limit(1);
      if (!current) throw AppError.notFound("Knowledge document", documentId);
      if (current.status === "processing") throw AppError.conflict("Document is being processed right now");
      if (!current.mediaAssetId) throw new AppError("GONE", "The original file is no longer available; upload it again");
      const [updated] = await tx
        .update(knowledgeDocuments)
        .set({ status: "uploaded", error: null, updatedAt: new Date() })
        .where(and(eq(knowledgeDocuments.workspaceId, ws), eq(knowledgeDocuments.id, documentId)))
        .returning();
      if (!updated) throw AppError.notFound("Knowledge document", documentId);
      await writeAudit(tx, this.tenant, { action: "knowledge.document_reprocessed", targetType: "knowledge_document", targetId: documentId });
      return updated;
    });
    return toKnowledgeDocument(await this.enqueueDocument(doc));
  }

  private async enqueueDocument(doc: typeof knowledgeDocuments.$inferSelect): Promise<typeof knowledgeDocuments.$inferSelect> {
    const ws = this.tenant.workspaceId;
    try {
      await this.queues.add(
        "knowledge.embed",
        { workspaceId: ws, target: { kind: "document", documentId: doc.id } },
        { jobId: `embed-document-${doc.id}-${doc.updatedAt.getTime()}` },
      );
      return doc;
    } catch (err) {
      this.log.error({ err, documentId: doc.id }, "failed to enqueue knowledge.embed for document");
      const [failed] = await this.tenant.run((tx) =>
        tx
          .update(knowledgeDocuments)
          .set({ status: "failed", error: "queue_unavailable" })
          .where(and(eq(knowledgeDocuments.workspaceId, ws), eq(knowledgeDocuments.id, doc.id)))
          .returning(),
      );
      return failed ?? doc;
    }
  }
}
