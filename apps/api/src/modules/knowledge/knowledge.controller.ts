import { Controller, Delete, Get, HttpCode, Patch, Post, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import type {} from "@fastify/multipart";
import {
  CreateKnowledgeDocumentBody,
  CreateKnowledgeDocumentUploadFields,
  CreateKnowledgeItemBody,
  KnowledgeDocumentParams,
  KnowledgeItemListQuery,
  KnowledgeItemParams,
  KnowledgeSearchBody,
  UpdateKnowledgeItemBody,
  type KnowledgeDocument,
  type KnowledgeDocumentsResponse,
  type KnowledgeItem,
  type KnowledgeItemPage,
  type KnowledgeSearchResponse,
  type OkResponse,
} from "@ecom/contracts";
import { AppError } from "@ecom/shared";
import { z } from "zod";
import { Roles } from "../../common/decorators.js";
import { parseOrThrow, ZBody, ZParams, ZQuery } from "../../common/zod.js";
import { KNOWLEDGE_PDF_MAX_BYTES, KnowledgeService, type UploadedPdf } from "./knowledge.service.js";
import { KnowledgeSearchService } from "./knowledge.search.js";


type ItemParams = z.infer<typeof KnowledgeItemParams>;
type DocumentParams = z.infer<typeof KnowledgeDocumentParams>;

@Controller("knowledge")
export class KnowledgeController {
  constructor(
    private readonly knowledge: KnowledgeService,
    private readonly searchService: KnowledgeSearchService,
  ) {}

  /* ---------------------------------- Q&A ---------------------------------- */

  @Get("items")
  listItems(@ZQuery(KnowledgeItemListQuery) q: KnowledgeItemListQuery): Promise<KnowledgeItemPage> {
    return this.knowledge.listItems(q);
  }

  @Post("items")
  @Roles("owner", "admin")
  createItem(@ZBody(CreateKnowledgeItemBody) body: CreateKnowledgeItemBody): Promise<KnowledgeItem> {
    return this.knowledge.createItem(body);
  }

  @Patch("items/:itemId")
  @Roles("owner", "admin")
  updateItem(@ZParams(KnowledgeItemParams) p: ItemParams, @ZBody(UpdateKnowledgeItemBody) body: UpdateKnowledgeItemBody): Promise<KnowledgeItem> {
    return this.knowledge.updateItem(p.itemId, body);
  }

  @Delete("items/:itemId")
  @Roles("owner", "admin")
  deleteItem(@ZParams(KnowledgeItemParams) p: ItemParams): Promise<OkResponse> {
    return this.knowledge.deleteItem(p.itemId);
  }

  /* -------------------------------- Documents ------------------------------- */

  @Get("documents")
  listDocuments(): Promise<KnowledgeDocumentsResponse> {
    return this.knowledge.listDocuments();
  }

  /**
   * Two ways in:
   * - multipart/form-data with one PDF part (`file`) and an optional `title` field (placed before the file);
   *   the API stores it in S3/R2 and queues processing.
   * - JSON `{ mediaAssetId, title? }` after a presigned upload through POST /media/uploads.
   */
  @Post("documents")
  @Roles("owner", "admin")
  async createDocument(@Req() req: FastifyRequest): Promise<KnowledgeDocument> {
    if (!req.isMultipart()) {
      return this.knowledge.createDocumentFromMedia(parseOrThrow(CreateKnowledgeDocumentBody, req.body, "body"));
    }
    return this.knowledge.createDocumentFromUpload(await readPdfPart(req));
  }

  @Delete("documents/:documentId")
  @Roles("owner", "admin")
  deleteDocument(@ZParams(KnowledgeDocumentParams) p: DocumentParams): Promise<OkResponse> {
    return this.knowledge.deleteDocument(p.documentId);
  }

  @Post("documents/:documentId/reprocess")
  @Roles("owner", "admin")
  @HttpCode(200)
  reprocessDocument(@ZParams(KnowledgeDocumentParams) p: DocumentParams): Promise<KnowledgeDocument> {
    return this.knowledge.reprocessDocument(p.documentId);
  }

  /* --------------------------------- Search --------------------------------- */

  @Post("search")
  @HttpCode(200)
  search(@ZBody(KnowledgeSearchBody) body: KnowledgeSearchBody): Promise<KnowledgeSearchResponse> {
    return this.searchService.search(body);
  }
}

async function readPdfPart(req: FastifyRequest): Promise<UploadedPdf> {
  let part;
  try {
    part = await req.file({ limits: { fileSize: KNOWLEDGE_PDF_MAX_BYTES, files: 1, fields: 5, fieldSize: 1024 } });
  } catch (err) {
    throw multipartError(err);
  }
  if (!part) throw AppError.validation({ file: ["required"] }, "A PDF file is required");

  let buffer: Buffer;
  try {
    buffer = await part.toBuffer();
  } catch (err) {
    throw multipartError(err);
  }
  if (part.file.truncated) {
    throw new AppError("PAYLOAD_TOO_LARGE", "PDF is too large", { details: { maxBytes: KNOWLEDGE_PDF_MAX_BYTES } });
  }

  const rawTitle = part.fields.title;
  const titleValue = rawTitle && !Array.isArray(rawTitle) && rawTitle.type === "field" ? rawTitle.value : undefined;
  const fields = parseOrThrow(CreateKnowledgeDocumentUploadFields, { title: typeof titleValue === "string" && titleValue.trim() ? titleValue : undefined }, "body");

  return { buffer, fileName: part.filename || "document.pdf", mimeType: part.mimetype, title: fields.title };
}

function multipartError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const code = (err as { code?: string } | null)?.code;
  if (code === "FST_REQ_FILE_TOO_LARGE") {
    return new AppError("PAYLOAD_TOO_LARGE", "PDF is too large", { details: { maxBytes: KNOWLEDGE_PDF_MAX_BYTES } });
  }
  if (code === "FST_INVALID_MULTIPART_CONTENT_TYPE" || code === "FST_FILES_LIMIT" || code === "FST_PARTS_LIMIT" || code === "FST_FIELDS_LIMIT") {
    return AppError.badRequest("Malformed upload", { reason: code });
  }
  return new AppError("BAD_REQUEST", "Could not read the upload", { cause: err });
}
