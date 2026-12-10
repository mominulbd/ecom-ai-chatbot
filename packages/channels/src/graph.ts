/**
 * Minimal, dependency-free HTTP client for the Meta Graph API (graph.facebook.com), the Instagram API with
 * Instagram Login (graph.instagram.com) and the WhatsApp Cloud API (graph.facebook.com).
 *
 * - Adds `appsecret_proof` to graph.facebook.com calls made with a user/page/system-user token.
 * - Times out every call (default 15 s). A timed-out POST is reported as kind "timeout" (outcome unknown).
 * - Parses usage headers (X-App-Usage, X-Page-Usage, X-Business-Use-Case-Usage) and reports them via onUsage.
 * - Throws MetaApiError (see errors.ts) for every non-2xx response.
 * Never logs tokens.
 */
import { appSecretProof } from "@ecom/shared/crypto";
import { MetaApiError, metaErrorFromResponse } from "./errors.js";

export interface MetaUsage {
  /** Highest usage percentage reported in any usage header (0..100+). */
  percent: number;
  /** Minutes until access is regained when throttled (BUC header), else 0. */
  regainAccessMinutes: number;
  /** Which header the max came from. */
  source: "app" | "page" | "business_use_case" | "instagram";
}

export interface MetaConfig {
  appId: string;
  appSecret: string;
  /** Accepted during app-secret rotation (signature checks only). */
  appSecretPrevious?: string | undefined;
  /** e.g. "v24.0". */
  graphVersion: string;
  /** Instagram API with Instagram Login credentials. */
  instagramAppId: string;
  instagramAppSecret: string;
  /** Per-call timeout (ms). Default 15 000. */
  timeoutMs?: number;
  /** Injected fetch (tests). Defaults to global fetch. */
  fetch?: typeof fetch;
  /** Called after each response that carried usage headers. */
  onUsage?: (usage: MetaUsage, ctx: { path: string }) => void;
}

/** Builds a MetaConfig from parsed env (apiEnvSchema / workerEnvSchema / ingestEnvSchema subsets). */
export function metaConfigFromEnv(env: {
  META_APP_ID: string;
  META_APP_SECRET: string;
  META_APP_SECRET_PREVIOUS?: string | undefined;
  META_GRAPH_VERSION: string;
  INSTAGRAM_APP_ID: string;
  INSTAGRAM_APP_SECRET: string;
}): MetaConfig {
  return {
    appId: env.META_APP_ID,
    appSecret: env.META_APP_SECRET,
    appSecretPrevious: env.META_APP_SECRET_PREVIOUS,
    graphVersion: env.META_GRAPH_VERSION,
    instagramAppId: env.INSTAGRAM_APP_ID,
    instagramAppSecret: env.INSTAGRAM_APP_SECRET,
  };
}

export type GraphHost = "facebook" | "instagram";

export const GRAPH_HOSTS: Record<GraphHost, string> = {
  facebook: "https://graph.facebook.com",
  instagram: "https://graph.instagram.com",
};

type QueryValue = string | number | boolean | null | undefined;

export interface GraphRequest {
  method?: "GET" | "POST" | "DELETE";
  host?: GraphHost;
  /** Path after the version, e.g. "/me/messages" (or a full URL with `absolute: true`). */
  path: string;
  /** Prefix the path with the Graph version (default true). */
  versioned?: boolean;
  /** Treat `path` as an absolute URL (paging `next` links, api.instagram.com token endpoint). */
  absolute?: boolean;
  token?: string | undefined;
  query?: Record<string, QueryValue>;
  /** JSON body (POST). */
  json?: unknown;
  /** application/x-www-form-urlencoded body (POST). */
  form?: Record<string, QueryValue>;
  /** Send the token as `Authorization: Bearer` instead of the access_token query param. */
  bearer?: boolean;
  timeoutMs?: number;
  /** Skip appsecret_proof (app tokens, Instagram host). */
  noProof?: boolean;
}

function encodeQuery(q: Record<string, QueryValue> | undefined, into: URLSearchParams): void {
  if (!q) return;
  for (const [k, v] of Object.entries(q)) {
    if (v === undefined || v === null) continue;
    into.set(k, String(v));
  }
}

function parseJsonHeader(value: string | null): unknown {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

type UsageNumbers = { call_count?: number; total_cputime?: number; total_time?: number; estimated_time_to_regain_access?: number };

function maxPct(u: UsageNumbers | null | undefined): number {
  if (!u) return 0;
  return Math.max(u.call_count ?? 0, u.total_cputime ?? 0, u.total_time ?? 0);
}

/** Extracts the worst usage figure from Graph usage headers. */
export function parseUsageHeaders(headers: Headers): MetaUsage | null {
  let best: MetaUsage | null = null;
  const consider = (pct: number, regain: number, source: MetaUsage["source"]) => {
    if (!best || pct > best.percent || regain > best.regainAccessMinutes) {
      best = { percent: Math.max(pct, best?.percent ?? 0), regainAccessMinutes: Math.max(regain, best?.regainAccessMinutes ?? 0), source };
    }
  };
  const app = parseJsonHeader(headers.get("x-app-usage")) as UsageNumbers | null;
  if (app) consider(maxPct(app), 0, "app");
  const page = parseJsonHeader(headers.get("x-page-usage")) as UsageNumbers | null;
  if (page) consider(maxPct(page), page.estimated_time_to_regain_access ?? 0, "page");
  const buc = parseJsonHeader(headers.get("x-business-use-case-usage")) as Record<string, UsageNumbers[]> | null;
  if (buc && typeof buc === "object") {
    for (const list of Object.values(buc)) {
      if (!Array.isArray(list)) continue;
      for (const u of list) consider(maxPct(u), u.estimated_time_to_regain_access ?? 0, "business_use_case");
    }
  }
  const ig = parseJsonHeader(headers.get("x-ad-account-usage")) as UsageNumbers | null;
  if (ig) consider(maxPct(ig), 0, "instagram");
  return best;
}

export class GraphClient {
  private readonly fetchImpl: typeof fetch;

  constructor(readonly config: MetaConfig) {
    this.fetchImpl = config.fetch ?? fetch;
  }

  get version(): string {
    return this.config.graphVersion;
  }

  /** App access token ("app_id|app_secret") for debug_token and app-level edges. */
  appToken(): string {
    if (!this.config.appId || !this.config.appSecret) {
      throw new MetaApiError({ kind: "invalid_request", message: "META_APP_ID / META_APP_SECRET are not configured" });
    }
    return `${this.config.appId}|${this.config.appSecret}`;
  }

  buildUrl(req: GraphRequest): URL {
    const host = req.host ?? "facebook";
    let url: URL;
    if (req.absolute) {
      url = new URL(req.path);
    } else {
      const path = req.path.startsWith("/") ? req.path : `/${req.path}`;
      const versioned = req.versioned ?? true;
      url = new URL(`${GRAPH_HOSTS[host]}${versioned ? `/${this.config.graphVersion}` : ""}${path}`);
    }
    encodeQuery(req.query, url.searchParams);
    if (req.token && !req.bearer) url.searchParams.set("access_token", req.token);
    const isAppToken = req.token?.includes("|") ?? false;
    if (req.token && host === "facebook" && !req.noProof && !isAppToken && this.config.appSecret && url.hostname === "graph.facebook.com") {
      url.searchParams.set("appsecret_proof", appSecretProof(req.token, this.config.appSecret));
    }
    return url;
  }

  async request<T = unknown>(req: GraphRequest): Promise<T> {
    const method = req.method ?? "GET";
    const url = this.buildUrl(req);
    const headers: Record<string, string> = { accept: "application/json" };
    let body: string | undefined;
    if (req.json !== undefined) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(req.json);
    } else if (req.form) {
      headers["content-type"] = "application/x-www-form-urlencoded";
      const params = new URLSearchParams();
      encodeQuery(req.form, params);
      body = params.toString();
    }
    if (req.token && req.bearer) headers["authorization"] = `Bearer ${req.token}`;

    const timeoutMs = req.timeoutMs ?? this.config.timeoutMs ?? 15_000;
    let res: Response;
    try {
      res = await this.fetchImpl(url, { method, headers, body, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      const name = (err as { name?: string }).name;
      const timedOut = name === "TimeoutError" || name === "AbortError";
      // A POST whose connection dropped may or may not have been applied by Meta -> ambiguous.
      const kind = timedOut || method !== "GET" ? "timeout" : "temporary";
      throw new MetaApiError({
        kind,
        message: timedOut ? `Meta API timed out after ${timeoutMs} ms (${method} ${url.pathname})` : `Meta API network error (${method} ${url.pathname})`,
        cause: err,
      });
    }

    const usage = parseUsageHeaders(res.headers);
    if (usage && this.config.onUsage) {
      try {
        this.config.onUsage(usage, { path: url.pathname });
      } catch {
        /* observer errors never break calls */
      }
    }

    const text = await res.text();
    let json: unknown = null;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        json = { raw: text.slice(0, 500) };
      }
    }
    if (!res.ok || (json && typeof json === "object" && "error" in json && (json as { error: unknown }).error)) {
      const retryAfterHeader = Number(res.headers.get("retry-after"));
      const retryAfterMs = Number.isFinite(retryAfterHeader) && retryAfterHeader > 0
        ? retryAfterHeader * 1000
        : usage && usage.regainAccessMinutes > 0
          ? usage.regainAccessMinutes * 60_000
          : null;
      throw metaErrorFromResponse(res.status, json, retryAfterMs);
    }
    return json as T;
  }

  get<T = unknown>(path: string, opts: Omit<GraphRequest, "path" | "method"> = {}): Promise<T> {
    return this.request<T>({ ...opts, path, method: "GET" });
  }

  post<T = unknown>(path: string, opts: Omit<GraphRequest, "path" | "method"> = {}): Promise<T> {
    return this.request<T>({ ...opts, path, method: "POST" });
  }

  delete<T = unknown>(path: string, opts: Omit<GraphRequest, "path" | "method"> = {}): Promise<T> {
    return this.request<T>({ ...opts, path, method: "DELETE" });
  }

  /** Follows `paging.next` links until `max` items are collected. */
  async paginate<T>(path: string, opts: Omit<GraphRequest, "path" | "method"> = {}, max = 500): Promise<T[]> {
    const items: T[] = [];
    let page = await this.get<{ data?: T[]; paging?: { next?: string } }>(path, opts);
    for (;;) {
      items.push(...(page.data ?? []));
      const next = page.paging?.next;
      if (!next || items.length >= max) break;
      // `next` already carries access_token + appsecret_proof.
      page = await this.request<{ data?: T[]; paging?: { next?: string } }>({ path: next, absolute: true, timeoutMs: opts.timeoutMs });
    }
    return items.slice(0, max);
  }
}
