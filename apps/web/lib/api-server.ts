/**
 * Server-side API client for Server Components, Route Handlers and Server Actions.
 * Forwards the incoming Cookie header to apps/api (API_INTERNAL_URL) and the selected workspace.
 *
 *   const me = await serverApi.call("me");
 */
import type { MeResponse } from "@ecom/contracts";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { WORKSPACE_COOKIE, createApiClient } from "./api";
import { ApiError } from "./api-error";
import { serverEnv } from "./env";

async function forwardedHeaders(): Promise<Record<string, string>> {
  const [cookieStore, h] = await Promise.all([cookies(), headers()]);
  const out: Record<string, string> = {};
  const cookie = cookieStore.toString();
  if (cookie) out.cookie = cookie;
  const forwardedFor = h.get("x-forwarded-for");
  if (forwardedFor) out["x-forwarded-for"] = forwardedFor;
  const requestId = h.get("x-request-id");
  if (requestId) out["x-request-id"] = requestId;
  const ua = h.get("user-agent");
  if (ua) out["user-agent"] = ua;
  return out;
}

export const serverApi = createApiClient({
  baseUrl: serverEnv().API_INTERNAL_URL.replace(/\/$/, ""),
  headers: forwardedHeaders,
  workspaceId: async () => (await cookies()).get(WORKSPACE_COOKIE)?.value ?? null,
});

/**
 * Current session (`GET /me`) for this request, deduplicated per render.
 * Returns null when signed out; rethrows other errors (handled by error boundaries).
 */
export const getMe = cache(async (): Promise<MeResponse | null> => {
  try {
    return await serverApi.call("me");
  } catch (error) {
    if (error instanceof ApiError && (error.kind === "unauthenticated" || error.status === 401)) return null;
    throw error;
  }
});

/** Workspace id the UI should use: cookie if still a membership, else the API's active one, else the first. */
export async function resolveWorkspaceId(me: MeResponse): Promise<string | null> {
  const store = await cookies();
  // An active support session always pins the impersonated tenant.
  if (me.impersonation) return me.impersonation.workspaceId;
  const fromCookie = store.get(WORKSPACE_COOKIE)?.value;
  const active = me.workspaces.filter((w) => w.status === "active");
  if (fromCookie && me.workspaces.some((w) => w.workspaceId === fromCookie)) return fromCookie;
  if (me.activeWorkspaceId && me.workspaces.some((w) => w.workspaceId === me.activeWorkspaceId)) return me.activeWorkspaceId;
  return active[0]?.workspaceId ?? me.workspaces[0]?.workspaceId ?? null;
}
