import { ErrorResponse, type ErrorCode } from "@ecom/contracts";

/** Coarse error category used for UI copy (`common.errors.<kind>`). */
export type ApiErrorKind =
  | "network"
  | "unauthenticated"
  | "forbidden"
  | "notFound"
  | "conflict"
  | "validation"
  | "rateLimited"
  | "server"
  | "invalidResponse"
  | "unknown";

function kindFor(status: number, code?: ErrorCode): ApiErrorKind {
  if (code === "VALIDATION_FAILED" || code === "BAD_REQUEST") return "validation";
  if (code === "UNAUTHENTICATED" || status === 401) return "unauthenticated";
  if (code === "FORBIDDEN" || code === "NOT_A_MEMBER" || code === "IMPERSONATION_READ_ONLY" || status === 403) return "forbidden";
  if (code === "NOT_FOUND" || code === "GONE" || status === 404 || status === 410) return "notFound";
  if (code === "CONFLICT" || code === "PRECONDITION_FAILED" || status === 409 || status === 412) return "conflict";
  if (code === "RATE_LIMITED" || status === 429) return "rateLimited";
  if (status === 422 || status === 400) return "validation";
  if (status >= 500) return "server";
  return "unknown";
}

/** Typed error thrown by the API client for every non-2xx / network / schema failure. */
export class ApiError extends Error {
  override readonly name = "ApiError";
  readonly status: number;
  readonly code: ErrorCode | undefined;
  readonly kind: ApiErrorKind;
  /** Field errors for VALIDATION_FAILED (path → messages). */
  readonly fields: Record<string, string[]> | undefined;
  readonly details: Record<string, unknown> | undefined;
  readonly requestId: string | undefined;
  /** Endpoint key or path, for logging. */
  readonly endpoint: string | undefined;

  constructor(init: {
    status: number;
    message: string;
    code?: ErrorCode;
    kind?: ApiErrorKind;
    fields?: Record<string, string[]>;
    details?: Record<string, unknown>;
    requestId?: string;
    endpoint?: string;
    cause?: unknown;
  }) {
    super(init.message, init.cause !== undefined ? { cause: init.cause } : undefined);
    this.status = init.status;
    this.code = init.code;
    this.kind = init.kind ?? kindFor(init.status, init.code);
    this.fields = init.fields;
    this.details = init.details;
    this.requestId = init.requestId;
    this.endpoint = init.endpoint;
  }

  /** Builds an ApiError from a fetch Response (body may or may not be the contract error shape). */
  static async fromResponse(res: Response, endpoint?: string): Promise<ApiError> {
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      /* non-JSON error page (proxy / gateway) */
    }
    const parsed = ErrorResponse.safeParse(body);
    const requestId = res.headers.get("x-request-id") ?? undefined;
    if (parsed.success) {
      const e = parsed.data.error;
      return new ApiError({
        status: res.status,
        message: e.message,
        code: e.code,
        fields: e.fields,
        details: e.details,
        requestId: e.requestId ?? requestId,
        endpoint,
      });
    }
    return new ApiError({ status: res.status, message: res.statusText || `HTTP ${res.status}`, requestId, endpoint });
  }

  static network(cause: unknown, endpoint?: string): ApiError {
    return new ApiError({ status: 0, message: "Network request failed", kind: "network", cause, endpoint });
  }

  /** First message for a field path (react-hook-form `setError` helper). */
  fieldError(path: string): string | undefined {
    return this.fields?.[path]?.[0];
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
