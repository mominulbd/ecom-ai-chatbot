import { Controller, Get, Inject, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import type { HealthResponse } from "@ecom/contracts";
import { pingDb, type Database } from "@ecom/db";
import type { ApiEnv } from "@ecom/shared";
import { API_ENV } from "../config/config.module.js";
import { DB } from "../db/db.module.js";
import { Public } from "../common/decorators.js";
import { QueueService } from "../queue/queue.module.js";

const startedAt = Date.now();

/** GET /api/v1/health — liveness + dependency checks (used by Docker/Caddy health checks). */
@Controller("health")
@Public()
export class HealthController {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly queues: QueueService,
  ) {}

  @Get()
  async health(@Res({ passthrough: true }) reply: FastifyReply): Promise<HealthResponse> {
    const checks: HealthResponse["checks"] = {};
    const run = async (name: string, fn: () => Promise<number>) => {
      try {
        checks[name] = { status: "ok", latencyMs: await withTimeout(fn(), 2_000) };
      } catch (err) {
        checks[name] = { status: "down", error: (err as Error).message };
      }
    };
    await Promise.all([run("postgres", () => pingDb(this.db)), run("redis", () => this.queues.ping())]);
    const down = Object.values(checks).filter((c) => c.status === "down").length;
    const status: HealthResponse["status"] = down === 0 ? "ok" : checks.postgres?.status === "down" ? "down" : "degraded";
    if (status === "down") void reply.status(503);
    return { status, version: this.env.APP_VERSION, uptimeSec: Math.round((Date.now() - startedAt) / 1000), checks };
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`timeout after ${ms}ms`)), ms))]);
}
