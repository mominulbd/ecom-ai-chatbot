import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { WorkerEnv } from "@ecom/shared";

/** S3-compatible object storage (MinIO in dev, Cloudflare R2 in prod). */
export class ObjectStorage {
  readonly bucket: string;
  private readonly client: S3Client;

  constructor(env: Pick<WorkerEnv, "S3_ENDPOINT" | "S3_REGION" | "S3_BUCKET" | "S3_ACCESS_KEY_ID" | "S3_SECRET_ACCESS_KEY" | "S3_FORCE_PATH_STYLE">) {
    this.bucket = env.S3_BUCKET;
    this.client = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
    });
  }

  async put(key: string, body: Buffer, contentType: string, bucket = this.bucket): Promise<void> {
    await this.client.send(
      new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType, ContentLength: body.length }),
    );
  }

  async get(key: string, bucket = this.bucket, maxBytes = 50 * 1024 * 1024): Promise<Buffer> {
    const res = await this.client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!res.Body) throw new Error(`empty object ${bucket}/${key}`);
    if (res.ContentLength && res.ContentLength > maxBytes) throw new Error(`object too large (${res.ContentLength} bytes)`);
    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  /** Short-lived GET url (Meta downloads outbound attachments from it). */
  async signedGetUrl(key: string, expiresInSec = 3_600, bucket = this.bucket): Promise<string> {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: expiresInSec });
  }

  destroy(): void {
    this.client.destroy();
  }
}

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "audio/mpeg": ".mp3",
  "audio/mp4": ".m4a",
  "audio/aac": ".aac",
  "audio/ogg": ".ogg",
  "audio/wav": ".wav",
  "audio/x-wav": ".wav",
  "audio/webm": ".webm",
  "video/mp4": ".mp4",
  "video/quicktime": ".mov",
  "video/webm": ".webm",
  "application/pdf": ".pdf",
};

export function extensionFor(mimeType: string): string {
  return EXT_BY_MIME[mimeType.split(";")[0]!.trim().toLowerCase()] ?? "";
}

/** Storage key for a rehosted message attachment: ws/{workspaceId}/messages/{yyyy}/{mm}/{assetId}{ext}. */
export function messageMediaKey(workspaceId: string, mediaAssetId: string, mimeType: string, now = new Date()): string {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `ws/${workspaceId}/messages/${yyyy}/${mm}/${mediaAssetId}${extensionFor(mimeType)}`;
}
