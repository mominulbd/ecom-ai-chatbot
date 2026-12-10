import { Inject, Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { ApiEnv } from "@ecom/shared";
import { API_ENV } from "../../config/config.module.js";

/**
 * Minimal S3-compatible storage client for knowledge documents (MinIO in dev, Cloudflare R2 in prod).
 * Knowledge files are private: they are only read by the knowledge.embed worker, never served publicly.
 *
 * Key layout: `ws/{workspaceId}/knowledge/{documentId}/{safeFileName}`.
 */
@Injectable()
export class KnowledgeStorage implements OnApplicationShutdown {
  private readonly client: S3Client;
  readonly bucket: string;

  constructor(@Inject(API_ENV) env: ApiEnv) {
    this.bucket = env.S3_BUCKET;
    this.client = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
    });
  }

  static documentKey(workspaceId: string, documentId: string, fileName: string): string {
    return `ws/${workspaceId}/knowledge/${documentId}/${safeFileName(fileName)}`;
  }

  async put(key: string, body: Buffer, contentType: string, checksumSha256Hex: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        ContentLength: body.byteLength,
        Metadata: { sha256: checksumSha256Hex },
      }),
    );
  }

  async delete(bucket: string, key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  }

  onApplicationShutdown(): void {
    this.client.destroy();
  }
}

/** Keeps the original name readable (Bangla allowed) but strips path separators and control characters. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "document.pdf";
  const cleaned = base
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"|?*]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  const limited = cleaned.length > 120 ? cleaned.slice(cleaned.length - 120) : cleaned;
  return limited || "document.pdf";
}
