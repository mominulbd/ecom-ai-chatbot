import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { closeDb, createDb, type Database } from "@ecom/db";
import { getApiEnv } from "../config/config.module.js";

/** Injection token for the Drizzle client. */
export const DB = Symbol("DB");

let sharedDb: Database | undefined;
/** Single Drizzle client per process (also used by the Better Auth adapter). */
export function getDb(): Database {
  if (!sharedDb) {
    const env = getApiEnv();
    sharedDb = createDb({
      url: env.DATABASE_URL,
      max: env.DATABASE_POOL_MAX,
      statementTimeoutMs: env.DATABASE_STATEMENT_TIMEOUT_MS,
      appName: "ecom-api",
    });
  }
  return sharedDb;
}

/**
 * Global DB module.
 *   constructor(@Inject(DB) private readonly db: Database) {}
 * Prefer TenantContext.run(fn) for tenant queries (sets app.workspace_id for RLS).
 */
@Global()
@Module({
  providers: [{ provide: DB, useFactory: getDb }],
  exports: [DB],
})
export class DbModule implements OnApplicationShutdown {
  constructor(@Inject(DB) private readonly db: Database) {}

  async onApplicationShutdown(): Promise<void> {
    await closeDb(this.db);
    sharedDb = undefined;
  }
}
