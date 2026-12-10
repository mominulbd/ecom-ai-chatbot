/**
 * PATCH semantics helper.
 *
 * UpdateProductBody / UpdateVariantBody are default-free, but variant items inside a product PATCH reuse
 * VariantInput (which has defaults for new variants). `onlyProvided` / `rawKeys` keep only the keys that were
 * present in the raw JSON body, so an existing variant is not reset by defaults it never sent.
 */
export function onlyProvided<T extends object>(parsed: T, raw: unknown): Partial<T> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Partial<T> = {};
  for (const key of Object.keys(parsed) as Array<keyof T>) {
    if (Object.prototype.hasOwnProperty.call(raw, key)) out[key] = parsed[key];
  }
  return out;
}

/** Keys present on the raw object (for array items inside a PATCH body). */
export function rawKeys(raw: unknown): Set<string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return new Set();
  return new Set(Object.keys(raw));
}
