/**
 * Applies SQL migrations (packages/db/migrations) using the migrator/owner connection, then grants the
 * runtime role DML privileges. Idempotent; safe to run on every deploy.
 *
 *   dev:  pnpm db:migrate
 *   prod: node packages/db/dist/scripts/migrate.js   (DATABASE_MIGRATION_URL must be set)
 */
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { createLogger, dbScriptEnvSchema, loadEnv } from "@ecom/shared";

const log = createLogger({ service: "db-migrate" });

export const MIGRATIONS_DIR = fileURLToPath(new URL("../../migrations", import.meta.url));

export async function runMigrations(): Promise<void> {
  const env = loadEnv(dbScriptEnvSchema);
  const url = env.DATABASE_MIGRATION_URL ?? env.DATABASE_URL;
  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const db = drizzle(client);
    log.info({ dir: MIGRATIONS_DIR }, "applying migrations");
    await migrate(db, { migrationsFolder: MIGRATIONS_DIR, migrationsSchema: "drizzle", migrationsTable: "__migrations" });

    const role = env.DB_APP_ROLE;
    const [exists] = await client<{ exists: boolean }[]>`select exists(select 1 from pg_roles where rolname = ${role}) as exists`;
    if (exists?.exists) {
      // Identifiers cannot be bound as parameters; DB_APP_ROLE is validated by regex in the env schema.
      await client.unsafe(`
        grant usage on schema public to ${role};
        grant select, insert, update, delete on all tables in schema public to ${role};
        grant usage, select on all sequences in schema public to ${role};
        alter default privileges in schema public grant select, insert, update, delete on tables to ${role};
        alter default privileges in schema public grant usage, select on sequences to ${role};
        revoke update, delete on audit_logs from ${role};
      `);
      log.info({ role }, "granted runtime role privileges");
    } else {
      log.warn({ role }, "runtime role does not exist; skipping grants (create it, see packages/db/sql/create-app-role.sql)");
    }
    log.info("migrations complete");
  } finally {
    await client.end({ timeout: 5 });
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  runMigrations().catch((err: unknown) => {
    log.error({ err }, "migration failed");
    process.exit(1);
  });
}
