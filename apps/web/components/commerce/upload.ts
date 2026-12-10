"use client";

import type { MediaAsset } from "@ecom/contracts";
import { api } from "@/lib/api";

export const PRODUCT_IMAGE_TYPES = "image/jpeg,image/png,image/webp,image/gif,image/avif";
export const PRODUCT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

/** PUT to a presigned URL with upload progress (fetch has no upload progress). */
function putWithProgress(url: string, file: File, headers: Record<string, string>, onProgress: (pct: number) => void, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("upload failed"));
    xhr.onabort = () => reject(new DOMException("aborted", "AbortError"));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

/** Presign → direct upload to S3/R2 → verify. Returns the ready media asset (with its public URL). */
export async function uploadProductImage(file: File, onProgress: (pct: number) => void, signal?: AbortSignal): Promise<MediaAsset> {
  const up = await api.call("createUpload", {
    body: { fileName: file.name, contentType: file.type || "application/octet-stream", sizeBytes: file.size, purpose: "product_image" },
    signal,
  });
  await putWithProgress(up.uploadUrl, file, up.headers, onProgress, signal);
  onProgress(100);
  return api.call("completeUpload", { params: { mediaId: up.mediaAssetId }, signal });
}
