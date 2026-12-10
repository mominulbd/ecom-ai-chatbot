import type { AnyColumn, SQL } from "drizzle-orm";
import { sql } from "@ecom/db";
import { AppError } from "@ecom/shared";

/**
 * Opaque keyset cursors for "newest first" lists ordered by (sortKey DESC, id DESC).
 *
 * The sort key is carried as the Postgres text rendering of the timestamptz (`::text`), not a JS Date:
 * Postgres keeps microseconds and JS Dates only milliseconds, so a Date round-trip could skip or repeat rows
 * that share a millisecond.
 */
export interface KeysetPosition {
  /** timestamptz rendered by Postgres (`value::text`). */
  t: string;
  /** Row id (UUIDv7) tie-breaker. */
  id: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** e.g. "2026-12-10 09:15:02.123456+00" or ISO; must start with a date. */
const TS_RE = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d{1,6})?([+-]\d{2}(:?\d{2})?|Z)?$/;

export function encodeCursor(pos: KeysetPosition): string {
  return Buffer.from(JSON.stringify([pos.t, pos.id]), "utf8").toString("base64url");
}

export function decodeCursor(cursor: string | undefined): KeysetPosition | null {
  if (!cursor) return null;
  try {
    const raw = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as unknown;
    if (Array.isArray(raw) && raw.length === 2) {
      const [t, id] = raw as [unknown, unknown];
      if (typeof t === "string" && typeof id === "string" && TS_RE.test(t) && UUID_RE.test(id)) return { t, id };
    }
  } catch {
    /* fall through */
  }
  throw AppError.validation({ cursor: ["invalid_cursor"] }, "Invalid cursor");
}

/** `(sortExpr, id) < (cursor.t, cursor.id)` for DESC/DESC keyset pagination. */
export function keysetBefore(sortExpr: SQL | AnyColumn, idCol: AnyColumn, pos: KeysetPosition): SQL {
  return sql`(${sortExpr}, ${idCol}) < (${pos.t}::timestamptz, ${pos.id}::uuid)`;
}

/** Splits a limit+1 result into a page and the next cursor. */
export function toPage<R extends { sortKey: string; id: string }, T>(
  rows: R[],
  limit: number,
  map: (row: R) => T,
): { items: T[]; nextCursor: string | null } {
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const last = pageRows[pageRows.length - 1];
  return {
    items: pageRows.map(map),
    nextCursor: hasMore && last ? encodeCursor({ t: last.sortKey, id: last.id }) : null,
  };
}
