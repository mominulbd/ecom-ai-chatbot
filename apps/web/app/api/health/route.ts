import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const startedAt = Date.now();

/** Liveness probe for Docker / Caddy. Does not depend on the API (so a down API doesn't restart web). */
export function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "web",
      version: process.env.APP_VERSION ?? "dev",
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
