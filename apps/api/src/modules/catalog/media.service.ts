import { Injectable } from "@nestjs/common";
import { MediaPurpose, type CreateUploadBody, type CreateUploadResponse, type MediaAsset } from "@ecom/contracts";
import { and, eq, mediaAssets } from "@ecom/db";
import { AppError, uuidv7 } from "@ecom/shared";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { StorageService } from "./storage.service.js";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
const AUDIO_TYPES = ["audio/mpeg", "audio/mp4", "audio/aac", "audio/ogg", "audio/wav", "audio/webm"];
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
const DOC_TYPES = ["application/pdf"];

const MB = 1024 * 1024;

/** Allowed content types and max size per upload purpose. */
export const UPLOAD_RULES: Record<MediaPurpose, { types: readonly string[]; maxBytes: number; public: boolean }> = {
  product_image: { types: IMAGE_TYPES, maxBytes: 10 * MB, public: true },
  workspace_logo: { types: IMAGE_TYPES, maxBytes: 2 * MB, public: true },
  avatar: { types: IMAGE_TYPES, maxBytes: 2 * MB, public: true },
  message_attachment: { types: [...IMAGE_TYPES, ...AUDIO_TYPES, ...VIDEO_TYPES, ...DOC_TYPES], maxBytes: 25 * MB, public: false },
  knowledge_document: { types: DOC_TYPES, maxBytes: 25 * MB, public: false },
};

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/webm": "weba",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "application/pdf": "pdf",
};

function kindOf(mime: string): MediaAsset["kind"] {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  return "file";
}

type MediaRow = typeof mediaAssets.$inferSelect;

/**
 * Direct-to-storage uploads: POST /media/uploads (presigned PUT) -> browser PUTs the file -> POST /media/:id/complete
 * verifies the object (HEAD: exists, size, content type) and marks the asset ready.
 */
@Injectable()
export class MediaService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly storage: StorageService,
  ) {}

  async createUpload(body: CreateUploadBody): Promise<CreateUploadResponse> {
    const ws = this.tenant.workspaceId;
    const rule = UPLOAD_RULES[body.purpose];
    const contentType = body.contentType.toLowerCase().split(";")[0]!.trim();
    if (!rule.types.includes(contentType)) {
      throw new AppError("UNSUPPORTED_MEDIA_TYPE", `Content type ${contentType} is not allowed for ${body.purpose}`, {
        details: { allowed: rule.types },
      });
    }
    if (body.sizeBytes > rule.maxBytes) {
      throw new AppError("PAYLOAD_TOO_LARGE", `File exceeds ${rule.maxBytes} bytes`, { details: { maxBytes: rule.maxBytes } });
    }

    const id = uuidv7();
    const now = new Date();
    const month = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const key = `ws/${ws}/${body.purpose}/${month}/${id}.${EXT[contentType] ?? "bin"}`;
    const presigned = await this.storage.presignPut(key, contentType);

    await this.tenant.run((tx) =>
      tx.insert(mediaAssets).values({
        id,
        workspaceId: ws,
        kind: kindOf(contentType),
        purpose: body.purpose,
        bucket: this.storage.bucket,
        storageKey: key,
        fileName: body.fileName.slice(0, 255),
        mimeType: contentType,
        sizeBytes: body.sizeBytes,
        status: "pending",
        createdBy: this.tenant.request.user?.id ?? null,
      }),
    );

    return {
      mediaAssetId: id,
      uploadUrl: presigned.url,
      method: "PUT",
      headers: presigned.headers,
      expiresAt: presigned.expiresAt.toISOString(),
    };
  }

  async completeUpload(mediaId: string): Promise<MediaAsset> {
    const ws = this.tenant.workspaceId;
    const row = await this.tenant.run(async (tx) => {
      const [asset] = await tx
        .select()
        .from(mediaAssets)
        .where(and(eq(mediaAssets.workspaceId, ws), eq(mediaAssets.id, mediaId)))
        .limit(1);
      return asset;
    });
    if (!row) throw AppError.notFound("Media", mediaId);
    if (row.status === "ready") return this.toDto(row);

    const purpose = MediaPurpose.safeParse(row.purpose);
    const rule = purpose.success ? UPLOAD_RULES[purpose.data] : null;
    const head = await this.storage.head(row.storageKey);
    if (!head) throw new AppError("PRECONDITION_FAILED", "The file has not been uploaded yet", { details: { reason: "UPLOAD_MISSING" } });

    const headType = head.contentType?.toLowerCase().split(";")[0]?.trim() ?? row.mimeType;
    let failure: AppError | null = null;
    if (rule && head.sizeBytes > rule.maxBytes) {
      failure = new AppError("PAYLOAD_TOO_LARGE", "Uploaded file is too large", { details: { maxBytes: rule.maxBytes } });
    } else if (rule && !rule.types.includes(headType)) {
      failure = new AppError("UNSUPPORTED_MEDIA_TYPE", "Uploaded file type is not allowed");
    }
    if (failure) {
      await this.storage.delete(row.storageKey);
      await this.tenant.run((tx) =>
        tx.update(mediaAssets).set({ status: "failed" }).where(and(eq(mediaAssets.workspaceId, ws), eq(mediaAssets.id, mediaId))),
      );
      throw failure;
    }

    const [updated] = await this.tenant.run((tx) =>
      tx
        .update(mediaAssets)
        .set({ status: "ready", sizeBytes: head.sizeBytes, mimeType: headType })
        .where(and(eq(mediaAssets.workspaceId, ws), eq(mediaAssets.id, mediaId)))
        .returning(),
    );
    if (!updated) throw AppError.notFound("Media", mediaId);
    return this.toDto(updated);
  }

  /** URL a client can load: public URL for public purposes, a 1h signed URL otherwise. */
  async urlFor(row: Pick<MediaRow, "purpose" | "storageKey" | "status">): Promise<string | null> {
    if (row.status !== "ready") return null;
    const purpose = MediaPurpose.safeParse(row.purpose);
    if (purpose.success && UPLOAD_RULES[purpose.data].public) return this.storage.publicUrl(row.storageKey);
    return this.storage.presignGet(row.storageKey);
  }

  private async toDto(row: MediaRow): Promise<MediaAsset> {
    const purpose = MediaPurpose.safeParse(row.purpose);
    return {
      id: row.id,
      kind: row.kind,
      purpose: purpose.success ? purpose.data : "message_attachment",
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      url: await this.urlFor(row),
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
