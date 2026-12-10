/**
 * Pure catalog rules (no DB): variant validation, titles and stock state. Unit-tested in product-rules.test.ts.
 */

/** A tracked variant at or below this quantity counts as "low stock". */
export const LOW_STOCK_THRESHOLD = 5;

export const DEFAULT_VARIANT_TITLE = "Default";

export interface VariantLike {
  sku?: string | null | undefined;
  title?: string | undefined;
  options: Record<string, string>;
}

/** "M / লাল" from option values in option-name order, or "Default" for a product without options. */
export function variantTitle(optionNames: readonly string[], options: Record<string, string>): string {
  const parts = optionNames.map((n) => options[n]?.trim()).filter((v): v is string => Boolean(v));
  return parts.length ? parts.join(" / ") : DEFAULT_VARIANT_TITLE;
}

/** Stable key for an option combination (order-independent of object key order). */
export function optionsKey(optionNames: readonly string[], options: Record<string, string>): string {
  return optionNames.map((n) => `${n}=${(options[n] ?? "").trim().toLowerCase()}`).join("|");
}

export function normalizeSku(sku: string | null | undefined): string | null {
  const s = sku?.trim();
  return s ? s : null;
}

/** Trims option names, rejects duplicates. Returns field errors keyed like the request body. */
export function validateOptionNames(optionNames: readonly string[]): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  const seen = new Set<string>();
  optionNames.forEach((name, i) => {
    const key = name.trim().toLowerCase();
    if (!key) (errors[`optionNames.${i}`] ??= []).push("required");
    else if (seen.has(key)) (errors[`optionNames.${i}`] ??= []).push("duplicate_option_name");
    seen.add(key);
  });
  return errors;
}

/**
 * Validates the full variant set of a product against its option names:
 * - without options: exactly one variant, with no option values
 * - with options: every variant has a non-empty value for each option name and no extra keys
 * - option combinations are unique; SKUs are unique within the set
 * `pathPrefix` is used to build error paths (e.g. "variants").
 */
export function validateVariantSet(
  optionNames: readonly string[],
  variants: ReadonlyArray<VariantLike>,
  pathPrefix = "variants",
): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  const push = (path: string, msg: string) => (errors[path] ??= []).push(msg);

  if (variants.length === 0) {
    push(pathPrefix, "at_least_one_variant");
    return errors;
  }
  if (optionNames.length === 0 && variants.length > 1) {
    push(pathPrefix, "options_required_for_multiple_variants");
  }

  const combos = new Map<string, number>();
  const skus = new Map<string, number>();
  variants.forEach((v, i) => {
    const keys = Object.keys(v.options);
    for (const k of keys) {
      if (!optionNames.includes(k)) push(`${pathPrefix}.${i}.options`, "unknown_option");
    }
    for (const name of optionNames) {
      if (!v.options[name]?.trim()) push(`${pathPrefix}.${i}.options.${name}`, "required");
    }
    const key = optionsKey(optionNames, v.options);
    if (optionNames.length > 0) {
      const prev = combos.get(key);
      if (prev !== undefined) push(`${pathPrefix}.${i}.options`, "duplicate_combination");
      else combos.set(key, i);
    }
    const sku = normalizeSku(v.sku);
    if (sku) {
      // SKUs are matched exactly (same as the DB unique index variants_ws_sku_uq).
      if (skus.has(sku)) push(`${pathPrefix}.${i}.sku`, "duplicate_sku");
      else skus.set(sku, i);
    }
  });
  return errors;
}

export interface StockVariant {
  stockQty: number;
  trackStock: boolean;
}

export interface StockState {
  /** Sum of stock over tracked variants. */
  totalStock: number;
  /** Nothing can be sold: every variant is tracked and at 0. */
  outOfStock: boolean;
  /** Sellable, but at least one tracked variant is at or below the threshold. */
  lowStock: boolean;
}

export function stockState(variants: ReadonlyArray<StockVariant>, threshold = LOW_STOCK_THRESHOLD): StockState {
  const tracked = variants.filter((v) => v.trackStock);
  const totalStock = tracked.reduce((s, v) => s + Math.max(0, v.stockQty), 0);
  const hasUntracked = tracked.length < variants.length;
  const outOfStock = variants.length > 0 && !hasUntracked && totalStock === 0;
  const lowStock = !outOfStock && tracked.some((v) => v.stockQty <= threshold);
  return { totalStock, outOfStock, lowStock };
}
