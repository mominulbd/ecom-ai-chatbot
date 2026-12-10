#!/usr/bin/env node
/**
 * Container HEALTHCHECK for every Node image (api, ingest, worker, web). No curl/wget needed.
 *
 * The probe target is derived from APP (baked into the image) and the same port variables the
 * services read, so changing a port in .env keeps the healthcheck correct:
 *
 *   api     http://127.0.0.1:$API_PORT/api/v1/health        (503 when Postgres is down)
 *   ingest  http://127.0.0.1:$INGEST_PORT/healthz
 *   worker  http://127.0.0.1:$WORKER_HEALTH_PORT/healthz
 *   web     http://127.0.0.1:$PORT/api/health
 *
 * HEALTHCHECK_URL overrides the target entirely. Exit code 0 = healthy, 1 = unhealthy.
 */
const app = process.env.APP ?? "";
const targets = {
  api: () => `http://127.0.0.1:${process.env.API_PORT || 4000}/api/v1/health`,
  ingest: () => `http://127.0.0.1:${process.env.INGEST_PORT || 4100}/healthz`,
  worker: () => `http://127.0.0.1:${process.env.WORKER_HEALTH_PORT || 4200}/healthz`,
  web: () => `http://127.0.0.1:${process.env.PORT || 3000}/api/health`,
};

const url = process.env.HEALTHCHECK_URL || targets[app]?.();
if (!url) {
  console.error(`healthcheck: unknown APP "${app}" and no HEALTHCHECK_URL`);
  process.exit(1);
}

try {
  const res = await fetch(url, { signal: AbortSignal.timeout(4000), headers: { "user-agent": "docker-healthcheck" } });
  if (!res.ok) {
    console.error(`healthcheck: ${url} -> HTTP ${res.status}`);
    process.exit(1);
  }
  process.exit(0);
} catch (err) {
  console.error(`healthcheck: ${url} -> ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
