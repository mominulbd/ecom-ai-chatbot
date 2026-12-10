/**
 * Application errors. Browser-safe. The API exception filter serializes AppError into the
 * contracts ErrorResponse shape: { error: { code, message, fields?, details?, requestId } }.
 */
import type { ErrorCode } from "@ecom/contracts";

export type { ErrorCode };

export const ERROR_HTTP_STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  VALIDATION_FAILED: 422,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  GONE: 410,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  RATE_LIMITED: 429,
  PRECONDITION_FAILED: 412,
  WORKSPACE_REQUIRED: 400,
  NOT_A_MEMBER: 403,
  WORKSPACE_SUSPENDED: 403,
  IMPERSONATION_READ_ONLY: 403,
  CHANNEL_NEEDS_REAUTH: 409,
  CHANNEL_WINDOW_CLOSED: 409,
  CHANNEL_API_ERROR: 502,
  AI_UNAVAILABLE: 503,
  INSUFFICIENT_STOCK: 409,
  INVALID_STATUS_TRANSITION: 409,
  INTERNAL: 500,
  SERVICE_UNAVAILABLE: 503,
};

export interface AppErrorOptions {
  details?: Record<string, unknown>;
  fields?: Record<string, string[]>;
  cause?: unknown;
  /** Override the default HTTP status for the code. */
  status?: number;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;
  readonly fields?: Record<string, string[]>;

  constructor(code: ErrorCode, message: string, options: AppErrorOptions = {}) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "AppError";
    this.code = code;
    this.status = options.status ?? ERROR_HTTP_STATUS[code];
    if (options.details) this.details = options.details;
    if (options.fields) this.fields = options.fields;
  }

  static notFound(entity: string, id?: string): AppError {
    return new AppError("NOT_FOUND", id ? `${entity} ${id} not found` : `${entity} not found`, { details: { entity } });
  }
  static forbidden(message = "Forbidden"): AppError {
    return new AppError("FORBIDDEN", message);
  }
  static unauthenticated(message = "Authentication required"): AppError {
    return new AppError("UNAUTHENTICATED", message);
  }
  static conflict(message: string, details?: Record<string, unknown>): AppError {
    return new AppError("CONFLICT", message, details ? { details } : {});
  }
  static badRequest(message: string, details?: Record<string, unknown>): AppError {
    return new AppError("BAD_REQUEST", message, details ? { details } : {});
  }
  static validation(fields: Record<string, string[]>, message = "Validation failed"): AppError {
    return new AppError("VALIDATION_FAILED", message, { fields });
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError || (typeof err === "object" && err !== null && (err as { name?: string }).name === "AppError");
}

/** Converts zod issues ({ path, message }[]) into a fields map: "items.0.quantity" -> ["Too small"]. */
export function issuesToFields(issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>): Record<string, string[]> {
  const fields: Record<string, string[]> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join(".") || "_";
    (fields[key] ??= []).push(issue.message);
  }
  return fields;
}
