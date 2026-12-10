/** Postgres unique_violation (23505), unwrapping drizzle's DrizzleQueryError.cause. */
export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  let e: unknown = err;
  for (let i = 0; i < 3 && e; i++) {
    const o = e as { code?: unknown; constraint_name?: unknown; constraint?: unknown; cause?: unknown };
    if (o.code === "23505") {
      if (!constraint) return true;
      return o.constraint_name === constraint || o.constraint === constraint;
    }
    e = o.cause;
  }
  return false;
}
