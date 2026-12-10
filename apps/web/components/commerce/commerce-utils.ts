/**
 * Commerce UI helpers (browser-safe): money input conversion, district labels, status tones.
 * Money is always integer poisha (`*Minor`); taka text is only for inputs.
 */
import { BD_DISTRICTS, findDistrict, type OrderStatus, type ProductListItem } from "@ecom/contracts";
import { parseTakaToMinor } from "@ecom/shared/format";
import type { BadgeTone } from "@/components/ui/badge";
import type { Locale } from "@/i18n/config";

/** Poisha → plain taka text for an input ("1250" / "1250.5"), Latin digits so it stays editable. */
export function minorToInput(minor: number | null | undefined): string {
  if (minor === null || minor === undefined) return "";
  const taka = minor / 100;
  return Number.isInteger(taka) ? String(taka) : taka.toFixed(2).replace(/0$/, "");
}

/** Taka text (Bangla digits, ৳, commas allowed) → poisha, or null when empty/invalid. */
export function inputToMinor(text: string): number | null {
  if (!text.trim()) return null;
  return parseTakaToMinor(text);
}

export function districtName(code: string | null | undefined, locale: Locale): string {
  if (!code) return "";
  const d = findDistrict(code);
  return d ? (locale === "bn" ? d.bn : d.en) : code;
}

export const DIVISION_ORDER = ["dhaka", "chattogram", "rajshahi", "khulna", "barishal", "sylhet", "rangpur", "mymensingh"] as const;

export function districtsByDivision() {
  return DIVISION_ORDER.map((division) => ({ division, districts: BD_DISTRICTS.filter((d) => d.division === division) }));
}

export const ORDER_STATUS_TONE: Record<OrderStatus, BadgeTone> = {
  draft: "ai",
  confirmed: "brand",
  packed: "info",
  shipped: "warning",
  delivered: "success",
  cancelled: "neutral",
  returned: "danger",
};

export type StockLevel = "in" | "low" | "out";

export function stockLevel(p: Pick<ProductListItem, "totalStock" | "lowStock" | "variantCount">, untrackedHint = false): StockLevel {
  if (p.lowStock) return "low";
  if (p.totalStock <= 0 && !untrackedHint) return "out";
  return "in";
}

/** Next statuses offered as primary actions (the rest stay in the overflow menu). */
export const PRIMARY_NEXT: Partial<Record<OrderStatus, OrderStatus>> = {
  draft: "confirmed",
  confirmed: "packed",
  packed: "shipped",
  shipped: "delivered",
};

/** Short random key for Idempotency-Key headers. */
export function newIdempotencyKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
