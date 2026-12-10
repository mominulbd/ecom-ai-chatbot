import { z } from "zod";

/**
 * Web runtime configuration.
 * - Server-only values are read lazily (never bundled to the client).
 * - NEXT_PUBLIC_* values are inlined at build time.
 */
const ServerEnv = z.object({
  /** apps/api base URL reachable from the Next server (Docker: http://api:4000). */
  API_INTERNAL_URL: z.url().default("http://localhost:4000"),
  /** Better Auth cookie prefix (must match apps/api `advanced.cookiePrefix`). */
  AUTH_COOKIE_PREFIX: z.string().min(1).default("ecom"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

let cached: z.infer<typeof ServerEnv> | null = null;

export function serverEnv(): z.infer<typeof ServerEnv> {
  if (typeof window !== "undefined") throw new Error("serverEnv() must not be called in the browser");
  if (!cached) {
    const parsed = ServerEnv.safeParse(process.env);
    if (!parsed.success) {
      throw new Error(`Invalid web environment: ${z.prettifyError(parsed.error)}`);
    }
    cached = parsed.data;
  }
  return cached;
}

/** Public, build-time config. */
export const publicEnv = {
  /** Canonical public URL of the app, e.g. https://app.ecomaichat.com (used for absolute links / metadata). */
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  /** Support contact shown in error states and the landing page. */
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "support@ecomaichat.com",
  /** Whether Google sign-in is enabled on the API (hides the button when false). */
  googleAuthEnabled: (process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED ?? "true") !== "false",
} as const;
