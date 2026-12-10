import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";
import { PATHNAME_HEADER } from "@/lib/constants";

/**
 * Request proxy (Next 16 replacement for middleware.ts).
 *
 * - Forwards the requested path to server layouts via `x-pathname` (used for `?next=` redirects).
 * - Optimistic auth gate: protected routes without a Better Auth session cookie go straight to /login.
 *   This is only a fast-path; real validation happens server-side in the (app)/(onboarding)/(admin)
 *   layouts via GET /api/v1/me (an expired/forged cookie is still rejected there).
 * - /admin additionally requires platform role, enforced in app/(admin)/admin/layout.tsx.
 */

const PROTECTED_PREFIXES = [
  "/home",
  "/inbox",
  "/comments",
  "/ai",
  "/products",
  "/orders",
  "/customers",
  "/channels",
  "/team",
  "/settings",
  "/tutorials",
  "/onboarding",
  "/admin",
];

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isProtected(pathname)) {
    const cookiePrefix = process.env.AUTH_COOKIE_PREFIX || "ecom";
    const session = getSessionCookie(request, { cookiePrefix });
    if (!session) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = "";
      url.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(url);
    }
  }

  const headers = new Headers(request.headers);
  headers.set(PATHNAME_HEADER, `${pathname}${search}`);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: [
    // Everything except Next internals, API routes (proxied to apps/api or handled by route handlers) and static files.
    "/((?!api/|_next/static|_next/image|favicon.ico|icon|apple-icon|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff2?|txt|xml|webmanifest)$).*)",
  ],
};
