import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

/**
 * API_INTERNAL_URL — base URL of apps/api reachable from the Next server
 * (e.g. http://localhost:4000 in dev, http://api:4000 inside Docker).
 *
 * In development the browser talks only to Next (same origin, cookies just work),
 * so /api/v1/* and /api/auth/* are proxied to the API. In production Caddy routes
 * those prefixes directly to the api container; the rewrites are kept as a fallback
 * only when API_INTERNAL_URL is present at build time.
 */
const apiInternalUrl = process.env.API_INTERNAL_URL ?? (process.env.NODE_ENV !== "production" ? "http://localhost:4000" : undefined);

/** Monorepo root, so standalone output traces workspace packages (@ecom/*). */
const monorepoRoot = path.resolve(process.cwd(), "../..");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: monorepoRoot,
  turbopack: { root: monorepoRoot },
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@ecom/contracts", "@ecom/shared"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.fbcdn.net" },
      { protocol: "https", hostname: "**.cdninstagram.com" },
      { protocol: "https", hostname: "**.r2.dev" },
      { protocol: "https", hostname: "**.r2.cloudflarestorage.com" },
      { protocol: "http", hostname: "localhost" },
    ],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    if (!apiInternalUrl) return [];
    const base = apiInternalUrl.replace(/\/$/, "");
    return {
      beforeFiles: [],
      afterFiles: [
        { source: "/api/v1/:path*", destination: `${base}/api/v1/:path*` },
        { source: "/api/auth/:path*", destination: `${base}/api/auth/:path*` },
      ],
      fallback: [],
    };
  },
};

export default withNextIntl(nextConfig);
