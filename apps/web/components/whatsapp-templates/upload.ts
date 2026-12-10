import { api } from "@/lib/api";

/** Uploads a file directly to storage (presigned PUT) and marks it ready. Returns the media asset id. */
export async function uploadMessageMedia(file: File): Promise<{ id: string; url: string | null }> {
  const up = await api.call("createUpload", {
    body: { fileName: file.name.slice(0, 255), contentType: file.type || "application/octet-stream", sizeBytes: file.size, purpose: "message_attachment" },
  });
  const res = await fetch(up.uploadUrl, { method: up.method, headers: up.headers, body: file });
  if (!res.ok) throw new Error(`upload ${res.status}`);
  const asset = await api.call("completeUpload", { params: { mediaId: up.mediaAssetId } });
  if (asset.status === "failed") throw new Error("upload failed");
  return { id: asset.id, url: asset.url };
}

/** Accepted header sample types per format (Meta: JPEG/PNG images, MP4 video, PDF documents). */
export const HEADER_ACCEPT = { IMAGE: "image/jpeg,image/png", VIDEO: "video/mp4", DOCUMENT: "application/pdf" } as const;
