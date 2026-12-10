import { APICallError, NoObjectGeneratedError, NoOutputGeneratedError, RetryError, TypeValidationError } from "ai";

/** Thrown when no candidate model could serve the request. */
export class LlmUnavailableError extends Error {
  constructor(
    message: string,
    readonly attempts: Array<{ model: string; error: string }>,
  ) {
    super(message);
    this.name = "LlmUnavailableError";
  }
}

/** The model answered but its structured output was missing or invalid. */
export class LlmOutputError extends Error {
  constructor(
    message: string,
    readonly model: string,
  ) {
    super(message);
    this.name = "LlmOutputError";
  }
}

function unwrap(err: unknown): unknown {
  if (RetryError.isInstance(err)) return err.lastError ?? err;
  return err;
}

/** Errors worth trying the next provider for: rate limits, 5xx, timeouts, network failures, bad keys. */
export function isFallbackError(err: unknown): boolean {
  const e = unwrap(err);
  if (APICallError.isInstance(e)) {
    const status = e.statusCode;
    if (status === undefined) return true;
    if (status === 408 || status === 409 || status === 429 || status >= 500) return true;
    // Misconfigured / revoked key or model not enabled on this account: another provider may work.
    if (status === 401 || status === 403 || status === 404) return true;
    return e.isRetryable;
  }
  if (e instanceof Error) {
    const name = e.name;
    if (name === "AbortError" || name === "TimeoutError") return true;
    const msg = `${e.message} ${(e as { code?: string }).code ?? ""}`;
    if (/fetch failed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket hang up|UND_ERR/i.test(msg)) return true;
  }
  return false;
}

/** Structured-output parse failures (handled by the caller: retry on Pro, then hand off). */
export function isOutputError(err: unknown): boolean {
  const e = unwrap(err);
  return NoObjectGeneratedError.isInstance(e) || NoOutputGeneratedError.isInstance(e) || TypeValidationError.isInstance(e);
}

export function errorMessage(err: unknown): string {
  const e = unwrap(err);
  if (APICallError.isInstance(e)) return `HTTP ${e.statusCode ?? "?"}: ${e.message}`.slice(0, 500);
  if (e instanceof Error) return `${e.name}: ${e.message}`.slice(0, 500);
  return String(e).slice(0, 500);
}
