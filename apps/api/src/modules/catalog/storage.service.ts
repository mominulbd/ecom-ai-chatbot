import { Inject, Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { ApiEnv, Logger } from "@ecom/shared";
import { API_ENV, APP_LOGGER } from "../../config/config.module.js";

export interface HeadResult {
  sizeBytes: number;
  contentType: string | null;
}

/**
 * S3-compatible object storage (MinIO in dev, Cloudflare R2 in prod).
 * Browsers upload directly with presigned PUT URLs; the API never proxies file bytes for uploads.
 * Public assets (product images) are served from S3_PUBLIC_URL (R2 public bucket / CDN) when configured,
 * otherwise from the path-style endpoint URL (MinIO with an anonymous-read policy on the bucket).
 */
@Injectable()
export class StorageService implements OnApplicationShutdown {
  private readonly client: S3Client;
  readonly bucket: string;

  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {
    this.bucket = env.S3_BUCKET;
    this.client = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
    });
  }

  /** Presigned PUT valid for `expiresInSec`. The client must send the same Content-Type header. */
  async presignPut(key: string, contentType: string, expiresInSec = 900): Promise<{ url: string; headers: Record<string, string>; expiresAt: Date }> {
    const cmd = new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType });
    const url = await getSignedUrl(this.client, cmd, { expiresIn: expiresInSec });
    return { url, headers: { "Content-Type": contentType }, expiresAt: new Date(Date.now() + expiresInSec * 1000) };
  }

  /** Presigned GET for private assets. */
  presignGet(key: string, expiresInSec = 3600): Promise<string> {
    return getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: expiresInSec });
  }

  /** Object metadata, or null when the object does not exist (upload not finished). */
  async head(key: string): Promise<HeadResult | null> {
    try {
      const res = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { sizeBytes: Number(res.ContentLength ?? 0), contentType: res.ContentType ?? null };
    } catch (err) {
      const status = (err as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (status === 404 || (err as { name?: string }).name === "NotFound") return null;
      throw err;
    }
  }

  /** Reads a whole object into memory (small files only: template samples). Throws when larger than `maxBytes`. */
  async getBytes(key: string, maxBytes: number): Promise<{ body: Uint8Array; contentType: string | null }> {
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    const size = Number(res.ContentLength ?? 0);
    if (size > maxBytes) throw new Error(`object ${key} is larger than ${maxBytes} bytes`);
    const body = res.Body ? await res.Body.transformToByteArray() : new Uint8Array();
    if (body.byteLength > maxBytes) throw new Error(`object ${key} is larger than ${maxBytes} bytes`);
    return { body, contentType: res.ContentType ?? null };
  }

  async delete(key: string): Promise<void> {
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
    } catch (err) {
      this.log.warn({ key, err: (err as Error).message }, "storage delete failed");
    }
  }

  /** Public URL for a key (product images). */
  publicUrl(key: string): string {
    const encoded = key.split("/").map(encodeURIComponent).join("/");
    if (this.env.S3_PUBLIC_URL) return `${this.env.S3_PUBLIC_URL.replace(/\/$/, "")}/${encoded}`;
    const endpoint = new URL(this.env.S3_ENDPOINT);
    if (this.env.S3_FORCE_PATH_STYLE) return `${endpoint.origin}/${this.bucket}/${encoded}`;
    return `${endpoint.protocol}//${this.bucket}.${endpoint.host}/${encoded}`;
  }

  onApplicationShutdown(): void {
    this.client.destroy();
  }
}
