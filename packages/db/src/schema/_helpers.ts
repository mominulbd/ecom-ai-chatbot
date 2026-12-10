import { randomBytes } from "node:crypto";
import { timestamp, uuid } from "drizzle-orm/pg-core";

/*
 * RULE: schema files must not import RUNTIME values from other workspace packages (type-only imports are fine):
 * drizzle-kit loads the schema with its own loader, before workspace packages are built.
 */

/** RFC 9562 UUIDv7 (same algorithm as @ecom/shared/ids uuidv7). */
export function uuidv7(now: number = Date.now()): string {
  const b = randomBytes(16);
  const ts = BigInt(now);
  for (let i = 0; i < 6; i++) b[i] = Number((ts >> BigInt(8 * (5 - i))) & 0xffn);
  b[6] = (b[6]! & 0x0f) | 0x70;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** UUIDv7 primary key (app generated; DB default gen_random_uuid() for raw SQL inserts). */
export const pk = () =>
  uuid("id")
    .primaryKey()
    .defaultRandom()
    .$defaultFn(() => uuidv7());

/** Timestamps with time zone, stored UTC. */
export const tsz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const createdAt = () => tsz("created_at").notNull().defaultNow();
export const updatedAt = () =>
  tsz("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const timestamps = () => ({ createdAt: createdAt(), updatedAt: updatedAt() });

/** Embedding vector size (OpenAI text-embedding-3-small). */
export const EMBEDDING_DIMENSIONS = 1536;
