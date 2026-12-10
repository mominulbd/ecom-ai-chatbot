/**
 * Typed API client built on the @ecom/contracts endpoints map.
 *
 *   const kpis = await api.call("homeKpis", { query: { range: "7d" } });
 *   const conv = await api.call("getConversation", { params: { conversationId } });
 *   await api.call("sendMessage", { params: { conversationId }, body: { ... } });
 *
 * - Same-origin fetch with credentials (Better Auth session cookie).
 * - Sends `X-Workspace-Id` for tenant-scoped endpoints (current workspace, or `workspaceId` override).
 * - Validates request bodies/queries with the contract's zod schemas before sending.
 * - zod-parses every response; non-2xx → `ApiError` (typed code, field errors, request id).
 *
 * React components should use the hooks in `@/lib/query` (`useApiQuery`, `useApiMutation`).
 * Server components use `serverApi` from `@/lib/api-server`.
 */
import {
  API_BASE_PATH,
  WORKSPACE_HEADER,
  buildPath,
  endpoints,
  type EndpointBody,
  type EndpointDef,
  type EndpointKey,
  type EndpointParams,
  type EndpointQuery,
  type EndpointResponse,
} from "@ecom/contracts";
import type { z } from "zod";
import { ApiError } from "./api-error";

/* -------------------------------------------------------------------------- */
/* Argument typing                                                             */
/* -------------------------------------------------------------------------- */

type Def<K extends EndpointKey> = (typeof endpoints)[K];

type ParamsArg<K extends EndpointKey> = EndpointParams<K> extends undefined ? { params?: undefined } : { params: EndpointParams<K> };

type QueryArg<K extends EndpointKey> = EndpointQuery<K> extends undefined
  ? { query?: undefined }
  : Record<string, never> extends EndpointQuery<K>
    ? { query?: EndpointQuery<K> }
    : { query: EndpointQuery<K> };

type BodyArg<K extends EndpointKey> = EndpointBody<K> extends undefined
  ? Def<K> extends { multipart: true }
    ? { body: FormData }
    : { body?: undefined }
  : Def<K> extends { multipart: true }
    ? { body: FormData }
    : { body: EndpointBody<K> };

export interface RequestOptions {
  /** Override the workspace header (defaults to the current workspace). */
  workspaceId?: string | null;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /** Sent as `Idempotency-Key` on POSTs (sends, order creation). */
  idempotencyKey?: string;
}

export type CallArgs<K extends EndpointKey> = ParamsArg<K> & QueryArg<K> & BodyArg<K> & RequestOptions;

/** True when every arg is optional, so `api.call(key)` is allowed. */
type ArgsOptional<K extends EndpointKey> = Record<string, never> extends CallArgs<K> ? true : false;

export type CallArgsTuple<K extends EndpointKey> = ArgsOptional<K> extends true ? [args?: CallArgs<K>] : [args: CallArgs<K>];

/* -------------------------------------------------------------------------- */
/* Workspace selection (set by <WorkspaceProvider>)                            */
/* -------------------------------------------------------------------------- */

/** Non-HttpOnly cookie remembering the selected workspace (read by server components too). */
export const WORKSPACE_COOKIE = "ecom_ws";

let currentWorkspaceId: string | null = null;

export function setApiWorkspace(id: string | null): void {
  currentWorkspaceId = id;
}

export function getApiWorkspace(): string | null {
  return currentWorkspaceId;
}

/* -------------------------------------------------------------------------- */
/* Core                                                                        */
/* -------------------------------------------------------------------------- */

export interface ApiClientConfig {
  /** Origin prefix. "" in the browser (same origin); API_INTERNAL_URL on the server. */
  baseUrl: string;
  /** Extra headers on every request (server: forwarded Cookie). */
  headers?: () => Record<string, string> | Promise<Record<string, string>>;
  /** Default workspace resolver. */
  workspaceId?: () => string | null | undefined | Promise<string | null | undefined>;
  fetch?: typeof fetch;
}

function serializeQuery(query: Record<string, unknown> | undefined): string {
  if (!query) return "";
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    if (Array.isArray(value)) {
      for (const v of value) sp.append(key, String(v));
    } else if (value instanceof Date) {
      sp.set(key, value.toISOString());
    } else {
      sp.set(key, String(value));
    }
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

function validationError(endpoint: string, error: z.ZodError): ApiError {
  const fields: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const path = issue.path.join(".") || "_";
    (fields[path] ??= []).push(issue.message);
  }
  return new ApiError({ status: 0, kind: "validation", code: "VALIDATION_FAILED", message: "Request validation failed", fields, endpoint });
}

export function createApiClient(config: ApiClientConfig) {
  const doFetch = config.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));

  async function call<K extends EndpointKey>(key: K, ...rest: CallArgsTuple<K>): Promise<EndpointResponse<K>> {
    const def = endpoints[key] as EndpointDef;
    const args = (rest[0] ?? {}) as {
      params?: Record<string, string | number>;
      query?: Record<string, unknown>;
      body?: unknown;
    } & RequestOptions;

    // Path params
    let path: string;
    if (def.params) {
      const parsed = def.params.safeParse(args.params ?? {});
      if (!parsed.success) throw validationError(String(key), parsed.error);
      path = buildPath(def.path, parsed.data as Record<string, string | number>);
    } else {
      path = def.path;
    }

    // Query
    let qs = "";
    if (def.query) {
      const parsed = def.query.safeParse(args.query ?? {});
      if (!parsed.success) throw validationError(String(key), parsed.error);
      qs = serializeQuery(parsed.data as Record<string, unknown>);
    }

    // Body
    const headers: Record<string, string> = { accept: def.responseType === "csv" ? "text/csv" : "application/json" };
    let body: BodyInit | undefined;
    if (args.body instanceof FormData) {
      body = args.body;
    } else if (def.body) {
      const parsed = def.body.safeParse(args.body ?? {});
      if (!parsed.success) throw validationError(String(key), parsed.error);
      body = JSON.stringify(parsed.data);
      headers["content-type"] = "application/json";
    } else if (args.body !== undefined) {
      body = JSON.stringify(args.body);
      headers["content-type"] = "application/json";
    }

    if (def.access === "workspace") {
      const ws = args.workspaceId !== undefined ? args.workspaceId : ((await config.workspaceId?.()) ?? null);
      if (ws) headers[WORKSPACE_HEADER] = ws;
    }
    if (args.idempotencyKey) headers["idempotency-key"] = args.idempotencyKey;
    Object.assign(headers, (await config.headers?.()) ?? {}, args.headers ?? {});

    const url = `${config.baseUrl}${API_BASE_PATH}${path}${qs}`;
    let res: Response;
    try {
      res = await doFetch(url, {
        method: def.method,
        headers,
        body,
        credentials: "include",
        cache: "no-store",
        signal: args.signal,
      });
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
      throw ApiError.network(cause, String(key));
    }

    if (!res.ok) throw await ApiError.fromResponse(res, String(key));

    if (def.responseType === "csv") return (await res.text()) as EndpointResponse<K>;

    let json: unknown;
    try {
      json = res.status === 204 ? { ok: true } : await res.json();
    } catch (cause) {
      throw new ApiError({ status: res.status, kind: "invalidResponse", message: "Response is not valid JSON", endpoint: String(key), cause });
    }
    const parsed = def.response.safeParse(json);
    if (!parsed.success) {
      if (process.env.NODE_ENV !== "production") {
        console.error(`[api] ${String(key)} response failed contract validation`, parsed.error.issues);
      }
      throw new ApiError({
        status: res.status,
        kind: "invalidResponse",
        message: `Response for ${String(key)} does not match the contract`,
        endpoint: String(key),
        requestId: res.headers.get("x-request-id") ?? undefined,
        cause: parsed.error,
      });
    }
    return parsed.data as EndpointResponse<K>;
  }

  return { call };
}

export type ApiClient = ReturnType<typeof createApiClient>;

/** Browser client (same origin; Next rewrites /api/v1 → API in dev, Caddy routes it in prod). */
export const api: ApiClient = createApiClient({
  baseUrl: "",
  workspaceId: () => currentWorkspaceId,
});
