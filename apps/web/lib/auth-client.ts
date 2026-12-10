"use client";

/**
 * Better Auth browser client. The API mounts Better Auth at /api/auth (same origin via Caddy in prod,
 * Next rewrite in dev), so the session cookie is first-party and HttpOnly.
 */
import { createAuthClient } from "better-auth/react";
import { AUTH_BASE_PATH } from "@ecom/contracts";
import { publicEnv } from "./env";

export const authClient = createAuthClient({
  baseURL: typeof window !== "undefined" ? window.location.origin : publicEnv.appUrl,
  basePath: AUTH_BASE_PATH,
});

export const { useSession, signOut } = authClient;

/** Better Auth error shape returned in `{ error }`. */
export interface AuthClientError {
  code?: string | undefined;
  message?: string | undefined;
  status: number;
}

/** Maps Better Auth error codes to auth.json translation keys. */
export function authErrorKey(error: AuthClientError | null | undefined, context: "login" | "signup"): string {
  const code = (error?.code ?? "").toUpperCase();
  if (error?.status === 429 || code.includes("TOO_MANY")) return "login.errors.tooMany";
  if (context === "login") {
    if (code === "EMAIL_NOT_VERIFIED") return "login.errors.unverified";
    if (code.includes("INVALID") || error?.status === 401) return "login.errors.invalid";
    return "login.errors.generic";
  }
  if (code.startsWith("USER_ALREADY_EXISTS") || code.includes("EMAIL_ALREADY")) return "signup.errors.emailTaken";
  if (code.includes("PASSWORD")) return "signup.errors.weakPassword";
  return "signup.errors.generic";
}

/** Sign out, clear client caches and go to /login. */
export async function signOutAndRedirect(to = "/login"): Promise<void> {
  try {
    await authClient.signOut();
  } finally {
    document.cookie = "ecom_ws=; path=/; max-age=0; samesite=lax";
    window.location.assign(to);
  }
}
