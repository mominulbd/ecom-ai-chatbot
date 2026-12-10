import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// drizzle-kit does not load .env itself; use the monorepo root .env when present.
if (existsSync("../../.env")) process.loadEnvFile("../../.env");

/**
 * drizzle-kit config. Generate migrations with `pnpm --filter @ecom/db db:generate`.
 * Hand-written SQL (extensions, RLS policies, grants) lives in custom migrations created with
 * `pnpm --filter @ecom/db db:generate:custom --name=<name>`.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema/index.ts",
  out: "./migrations",
  dbCredentials: {
    url: process.env.DATABASE_MIGRATION_URL ?? process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/ecom",
  },
  strict: true,
  verbose: true,
});
