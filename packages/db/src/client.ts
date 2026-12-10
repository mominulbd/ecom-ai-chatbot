import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema/index.js";

export type Schema = typeof schema;
export type Database = PostgresJsDatabase<Schema> & { $client: postgres.Sql };
/** A transaction handle (same query API as Database). */
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Anything that can run queries: the root db or a transaction. */
export type Executor = Database | Tx;

export interface CreateDbOptions {
  url: string;
  /** Pool size. */
  max?: number;
  /** statement_timeout in ms (0 = none). */
  statementTimeoutMs?: number;
  /** application_name shown in pg_stat_activity. */
  appName?: string;
  /** Log SQL (dev). */
  debug?: boolean;
}

/**
 * Creates a Drizzle client over postgres-js.
 * Connect as the runtime role (DATABASE_URL, non-superuser) so RLS applies.
 * Use `withWorkspace` for every tenant query and `withSystem` for audited cross-tenant work.
 */
export function createDb(opts: CreateDbOptions): Database {
  const client = postgres(opts.url, {
    max: opts.max ?? 10,
    idle_timeout: 30,
    connect_timeout: 10,
    prepare: true,
    connection: {
      application_name: opts.appName ?? "ecom",
      ...(opts.statementTimeoutMs ? { statement_timeout: opts.statementTimeoutMs } : {}),
    },
    // bigint columns use mode "number" in the schema; keep int8 parsing default for raw queries.
  });
  const db = drizzle(client, { schema, logger: opts.debug ?? false }) as Database;
  installDateSerializers(client);
  return db;
}

/**
 * Drizzle replaces postgres-js' date serializers with an identity function because its column mappers already turn
 * Date into ISO strings. A raw `Date` interpolated into a sql`` template (e.g. `sql\`created_at < ${since}\``) is
 * inferred as timestamptz by postgres-js and would then be sent as `String(date)` ("Thu Dec 10 2026 ... GMT+0600"),
 * which Postgres rejects. Serialize Date values as ISO 8601 and pass strings through unchanged.
 */
export function installDateSerializers(client: postgres.Sql): void {
  const serialize = (value: unknown) => (value instanceof Date ? value.toISOString() : value);
  const serializers = client.options.serializers as Record<string, (v: unknown) => unknown>;
  for (const oid of ["1184", "1114", "1082", "1083"]) serializers[oid] = serialize;
}

export async function closeDb(db: Database): Promise<void> {
  await db.$client.end({ timeout: 5 });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Runs `fn` in a transaction with `app.workspace_id` set (SET LOCAL semantics via set_config(..., true)).
 * RLS policies on tenant tables only expose rows of this workspace. Safe behind PgBouncer transaction mode.
 * Application code must STILL filter by workspace_id explicitly (RLS is the safety net).
 *
 * If called with a transaction (`tx`) it sets the variable on that transaction instead of opening a new one.
 */
export async function withWorkspace<T>(db: Executor, workspaceId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!UUID_RE.test(workspaceId)) throw new Error(`withWorkspace: invalid workspace id "${workspaceId}"`);
  return (db as Database).transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.workspace_id', ${workspaceId}, true)`);
    return fn(tx);
  });
}

/**
 * Runs `fn` with RLS bypassed for this transaction (`app.bypass_rls = on`). Use ONLY for platform work that
 * is inherently cross-tenant: webhook normalization (page id -> workspace), admin console, usage rollups,
 * outbox relay, seed. Callers in the API must write an audit log entry for admin access.
 */
export async function withSystem<T>(db: Executor, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return (db as Database).transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.bypass_rls', 'on', true)`);
    return fn(tx);
  });
}

/** Cheap connectivity probe for health checks. */
export async function pingDb(db: Database): Promise<number> {
  const start = performance.now();
  await db.execute(sql`select 1`);
  return Math.round(performance.now() - start);
}
