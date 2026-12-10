/**
 * Meta Graph / Instagram / WhatsApp Cloud API error mapping.
 *
 * Every failed call throws a MetaApiError with a coarse `kind` that callers act on:
 *   - token_invalid   -> mark the channel needs_reauth, notify the workspace (never retry)
 *   - window_closed   -> outside the 24h (or 7-day private reply) window; needs a template / human tag
 *   - rate_limited    -> back off (retryAfterMs) and pause this destination only
 *   - permission      -> missing permission / task on the asset (reconnect with the right scopes)
 *   - thread_owned    -> another app (e.g. Meta Business Agent) owns the thread (conversation routing)
 *   - recipient       -> the user can't be reached (blocked, deleted, unknown PSID, not on WhatsApp)
 *   - invalid_request -> bad payload; do not retry
 *   - temporary       -> transient Meta error / 5xx; safe to retry
 *   - timeout         -> no response; the send outcome is UNKNOWN (do not blindly retry a send)
 *   - unsupported     -> the adapter doesn't support this operation
 *   - unknown
 */
import { AppError } from "@ecom/shared/errors";

export type MetaErrorKind =
  | "token_invalid"
  | "window_closed"
  | "rate_limited"
  | "permission"
  | "thread_owned"
  | "recipient"
  | "invalid_request"
  | "temporary"
  | "timeout"
  | "unsupported"
  | "unknown";

export interface MetaErrorBody {
  message?: string;
  type?: string;
  code?: number;
  error_subcode?: number;
  error_user_title?: string;
  error_user_msg?: string;
  is_transient?: boolean;
  fbtrace_id?: string;
  error_data?: unknown;
}

export interface MetaApiErrorInit {
  kind: MetaErrorKind;
  message: string;
  httpStatus?: number | null;
  code?: number | null;
  subcode?: number | null;
  fbtraceId?: string | null;
  retryAfterMs?: number | null;
  cause?: unknown;
}

export class MetaApiError extends Error {
  readonly kind: MetaErrorKind;
  readonly httpStatus: number | null;
  readonly code: number | null;
  readonly subcode: number | null;
  readonly fbtraceId: string | null;
  /** Suggested wait before retrying (rate limits). */
  readonly retryAfterMs: number | null;

  constructor(init: MetaApiErrorInit) {
    super(init.message, init.cause !== undefined ? { cause: init.cause } : undefined);
    this.name = "MetaApiError";
    this.kind = init.kind;
    this.httpStatus = init.httpStatus ?? null;
    this.code = init.code ?? null;
    this.subcode = init.subcode ?? null;
    this.fbtraceId = init.fbtraceId ?? null;
    this.retryAfterMs = init.retryAfterMs ?? null;
  }

  /** True when retrying the same call later can succeed. */
  get retryable(): boolean {
    return this.kind === "temporary" || this.kind === "rate_limited";
  }

  /** True when the outcome of a send is unknown (do not retry blindly; reconcile via echoes/statuses). */
  get ambiguous(): boolean {
    return this.kind === "timeout";
  }

  /** Short machine code stored in messages.error_code, e.g. "meta:10/2018278". */
  get shortCode(): string {
    if (this.code === null) return `meta:${this.kind}`;
    return this.subcode !== null ? `meta:${this.code}/${this.subcode}` : `meta:${this.code}`;
  }

  /** Converts to the API error envelope (contracts ErrorCode). */
  toAppError(): AppError {
    const details = { kind: this.kind, metaCode: this.code, metaSubcode: this.subcode, fbtraceId: this.fbtraceId };
    switch (this.kind) {
      case "token_invalid":
        return new AppError("CHANNEL_NEEDS_REAUTH", this.message, { details, cause: this });
      case "window_closed":
        return new AppError("CHANNEL_WINDOW_CLOSED", this.message, { details, cause: this });
      case "rate_limited":
        return new AppError("RATE_LIMITED", this.message, { details, cause: this });
      default:
        return new AppError("CHANNEL_API_ERROR", this.message, { details, cause: this });
    }
  }
}

export function isMetaApiError(err: unknown): err is MetaApiError {
  return err instanceof MetaApiError || (typeof err === "object" && err !== null && (err as { name?: string }).name === "MetaApiError");
}

/* ----------------------------- classification ------------------------------ */

/** Graph platform / BUC throttling codes. */
const RATE_LIMIT_CODES = new Set([4, 17, 32, 613, 80001, 80002, 80003, 80004, 80005, 80006, 80008, 80009, 80014]);
/** WhatsApp Cloud API throttling: throughput, pair rate, spam rate, account rate. */
const WA_RATE_LIMIT_CODES = new Set([130429, 131048, 131056, 133016, 130472]);
/** Token problems. 190 = invalid/expired OAuth token; 102 = session key; 2500 = active token required. */
const TOKEN_CODES = new Set([190, 102, 2500]);
/** Permission problems. */
const PERMISSION_CODES = new Set([3, 10, 200, 230, 283, 299, 131005]);
/** Outside the messaging window (Messenger/IG subcodes; WA re-engagement). */
const WINDOW_SUBCODES = new Set([2018278, 2534022, 2018109]);
/** Another app / Meta Business Agent owns the thread. */
const THREAD_OWNED_SUBCODES = new Set([2018300, 2534037]);
/** Recipient unreachable. */
const RECIPIENT_SUBCODES = new Set([2018001, 2018108, 2534014, 2018218, 1545041]);
const WA_RECIPIENT_CODES = new Set([131026, 131030, 131021, 131050]);
/** Transient WhatsApp / Graph errors. */
const TEMPORARY_CODES = new Set([1, 2, 131000, 131016, 133004, 135000]);

export function classifyMetaError(httpStatus: number | null, body: MetaErrorBody | undefined): MetaErrorKind {
  const code = body?.code ?? null;
  const sub = body?.error_subcode ?? null;

  if (code !== null && TOKEN_CODES.has(code)) return "token_invalid";
  if (sub !== null && (sub === 463 || sub === 467 || sub === 460 || sub === 458 || sub === 459 || sub === 464 || sub === 492)) return "token_invalid";
  if (sub !== null && THREAD_OWNED_SUBCODES.has(sub)) return "thread_owned";
  if (sub !== null && WINDOW_SUBCODES.has(sub)) return "window_closed";
  if (code === 131047) return "window_closed";
  if (code !== null && (RATE_LIMIT_CODES.has(code) || WA_RATE_LIMIT_CODES.has(code))) return "rate_limited";
  if (sub !== null && RECIPIENT_SUBCODES.has(sub)) return "recipient";
  if (code === 551) return "recipient";
  if (code !== null && WA_RECIPIENT_CODES.has(code)) return "recipient";
  if (code !== null && PERMISSION_CODES.has(code)) return "permission";
  if (code !== null && code >= 200 && code < 300) return "permission";
  if (body?.is_transient) return "temporary";
  if (code !== null && TEMPORARY_CODES.has(code)) return "temporary";
  if (httpStatus === 429) return "rate_limited";
  if (httpStatus !== null && httpStatus >= 500) return "temporary";
  if (httpStatus === 401) return "token_invalid";
  if (httpStatus === 403) return "permission";
  if (code === 100 || (httpStatus !== null && httpStatus >= 400 && httpStatus < 500)) return "invalid_request";
  return "unknown";
}

/** Builds a MetaApiError from an HTTP response's status + JSON body. */
export function metaErrorFromResponse(httpStatus: number, json: unknown, retryAfterMs: number | null = null): MetaApiError {
  const body = (json && typeof json === "object" && "error" in json ? (json as { error: MetaErrorBody }).error : undefined) ?? undefined;
  const kind = classifyMetaError(httpStatus, body);
  const message = body?.error_user_msg || body?.message || `Meta API request failed with HTTP ${httpStatus}`;
  return new MetaApiError({
    kind,
    message,
    httpStatus,
    code: body?.code ?? null,
    subcode: body?.error_subcode ?? null,
    fbtraceId: body?.fbtrace_id ?? null,
    retryAfterMs: kind === "rate_limited" ? (retryAfterMs ?? 60_000) : null,
  });
}
