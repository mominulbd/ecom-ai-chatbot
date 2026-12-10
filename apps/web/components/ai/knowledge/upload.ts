import { API_BASE_PATH, KnowledgeDocument, WORKSPACE_HEADER, endpoints } from "@ecom/contracts";
import { getApiWorkspace } from "@/lib/api";
import { ApiError } from "@/lib/api-error";

/** Must match KNOWLEDGE_PDF_MAX_BYTES in apps/api knowledge.service.ts. */
export const KNOWLEDGE_PDF_MAX_BYTES = 20 * 1024 * 1024;
export const KNOWLEDGE_MAX_DOCUMENTS = 50;

/**
 * Uploads a PDF to POST /knowledge/documents as multipart/form-data with upload progress.
 * (fetch() has no upload progress events, so this uses XMLHttpRequest.) The response is validated
 * against the KnowledgeDocument contract; errors become ApiError like every other API call.
 * Uses `endpoints.uploadKnowledgeDocument` (multipart variant); a hand-rolled XHR is kept only for progress events.
 */
export function uploadKnowledgePdf(
  file: File,
  opts: { title?: string; onProgress?: (percent: number) => void; signal?: AbortSignal } = {},
): Promise<KnowledgeDocument> {
  const endpoint = "uploadKnowledgeDocument";
  const url = `${API_BASE_PATH}${endpoints.uploadKnowledgeDocument.path}`;
  return new Promise<KnowledgeDocument>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.withCredentials = true;
    xhr.setRequestHeader("accept", "application/json");
    const ws = getApiWorkspace();
    if (ws) xhr.setRequestHeader(WORKSPACE_HEADER, ws);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opts.onProgress?.(Math.min(99, Math.round((e.loaded / e.total) * 100)));
    };
    xhr.onerror = () => reject(ApiError.network(new Error("upload failed"), endpoint));
    xhr.onabort = () => reject(new DOMException("Upload aborted", "AbortError"));
    xhr.onload = () => {
      const headers = new Headers();
      const requestId = xhr.getResponseHeader("x-request-id");
      if (requestId) headers.set("x-request-id", requestId);
      headers.set("content-type", xhr.getResponseHeader("content-type") ?? "application/json");
      const res = new Response(xhr.responseText || null, { status: xhr.status || 500, headers });
      if (xhr.status < 200 || xhr.status >= 300) {
        void ApiError.fromResponse(res, endpoint).then(reject, reject);
        return;
      }
      let json: unknown;
      try {
        json = JSON.parse(xhr.responseText);
      } catch (cause) {
        reject(new ApiError({ status: xhr.status, kind: "invalidResponse", message: "Response is not valid JSON", endpoint, cause }));
        return;
      }
      const parsed = KnowledgeDocument.safeParse(json);
      if (!parsed.success) {
        reject(new ApiError({ status: xhr.status, kind: "invalidResponse", message: "Response does not match the contract", endpoint, cause: parsed.error }));
        return;
      }
      opts.onProgress?.(100);
      resolve(parsed.data);
    };

    if (opts.signal) {
      if (opts.signal.aborted) {
        reject(new DOMException("Upload aborted", "AbortError"));
        return;
      }
      opts.signal.addEventListener("abort", () => xhr.abort(), { once: true });
    }

    const form = new FormData();
    // Fields must come before the file part so the API sees them while streaming.
    if (opts.title?.trim()) form.append("title", opts.title.trim());
    form.append("file", file, file.name);
    xhr.send(form);
  });
}

export function formatBytes(bytes: number, number: (v: number, digits?: number) => string): { value: string; unit: "b" | "kb" | "mb" } {
  if (bytes < 1024) return { value: number(bytes), unit: "b" };
  if (bytes < 1024 * 1024) return { value: number(Math.round(bytes / 1024)), unit: "kb" };
  return { value: number(Math.round((bytes / 1024 / 1024) * 10) / 10, 1), unit: "mb" };
}
