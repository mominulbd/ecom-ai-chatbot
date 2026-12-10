/**
 * @ecom/db — Drizzle schema + tenant-safe client helpers.
 *
 *   const db = createDb({ url: env.DATABASE_URL });
 *   await withWorkspace(db, workspaceId, (tx) => tx.select().from(products).where(eq(products.workspaceId, workspaceId)));
 */
export * from "./client.js";
export * from "./defaults.js";
export * from "./whatsapp-templates.js";
export * as schema from "./schema/index.js";
export * from "./schema/index.js";
export { sql, eq, and, or, not, inArray, notInArray, isNull, isNotNull, desc, asc, gt, gte, lt, lte, ne, ilike, like, count, sum, max, min, exists } from "drizzle-orm";
export type { SQL, AnyColumn } from "drizzle-orm";
