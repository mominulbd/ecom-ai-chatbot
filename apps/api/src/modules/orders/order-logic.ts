/**
 * Pure order rules (no DB): COD totals, status transitions, stock effects, status side effects.
 * Unit-tested in order-logic.test.ts.
 */
import { ORDER_STATUS_TRANSITIONS, type OrderStatus, type OrderTotals } from "@ecom/contracts";
import { AppError } from "@ecom/shared";

/* --------------------------------- totals ---------------------------------- */

export interface PricedLine {
  unitPriceMinor: number;
  quantity: number;
}

export function lineTotal(line: PricedLine): number {
  if (!Number.isSafeInteger(line.unitPriceMinor) || line.unitPriceMinor < 0) throw new RangeError("unitPriceMinor must be a non-negative integer");
  if (!Number.isSafeInteger(line.quantity) || line.quantity < 1) throw new RangeError("quantity must be a positive integer");
  return line.unitPriceMinor * line.quantity;
}

/**
 * COD totals in poisha: subtotal = Σ unit × qty; total = subtotal + delivery − discount.
 * The discount may not exceed the subtotal (delivery is never discounted away implicitly).
 */
export function computeTotals(input: { lines: readonly PricedLine[]; deliveryChargeMinor: number; discountMinor?: number }): OrderTotals {
  const subtotalMinor = input.lines.reduce((s, l) => s + lineTotal(l), 0);
  const deliveryChargeMinor = input.deliveryChargeMinor;
  const discountMinor = input.discountMinor ?? 0;
  if (!Number.isSafeInteger(deliveryChargeMinor) || deliveryChargeMinor < 0) throw AppError.validation({ deliveryChargeMinor: ["invalid_amount"] });
  if (!Number.isSafeInteger(discountMinor) || discountMinor < 0) throw AppError.validation({ discountMinor: ["invalid_amount"] });
  if (discountMinor > subtotalMinor) throw AppError.validation({ discountMinor: ["discount_exceeds_subtotal"] });
  return { subtotalMinor, deliveryChargeMinor, discountMinor, totalMinor: subtotalMinor + deliveryChargeMinor - discountMinor };
}

/** Merges duplicate variant lines (same variant twice in a cart) into one line with summed quantity. */
export function mergeItems<T extends { variantId: string; quantity: number }>(items: readonly T[]): Array<{ variantId: string; quantity: number }> {
  const map = new Map<string, number>();
  for (const i of items) map.set(i.variantId, (map.get(i.variantId) ?? 0) + i.quantity);
  return [...map].map(([variantId, quantity]) => ({ variantId, quantity }));
}

/* ------------------------------- transitions ------------------------------- */

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_STATUS_TRANSITIONS[from].includes(to);
}

export function assertTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransition(from, to)) {
    throw new AppError("INVALID_STATUS_TRANSITION", `Cannot change order status from ${from} to ${to}`, {
      details: { from, to, allowed: ORDER_STATUS_TRANSITIONS[from] },
    });
  }
}

/** Orders in these statuses hold stock (deducted on confirmation, restored on cancel/return). */
export function isStockCommitted(status: OrderStatus): boolean {
  return status === "confirmed" || status === "packed" || status === "shipped" || status === "delivered";
}

export type StockEffect = "deduct" | "restock" | "none";

/** What a status change does to stock. `from = null` means a newly created order. */
export function stockEffect(from: OrderStatus | null, to: OrderStatus): StockEffect {
  const before = from ? isStockCommitted(from) : false;
  const after = isStockCommitted(to);
  if (!before && after) return "deduct";
  if (before && !after) return "restock";
  return "none";
}

/** Items and charges can be edited only before the order is packed. */
export function isEditable(status: OrderStatus): boolean {
  return status === "draft" || status === "confirmed";
}

/**
 * Net stock change per variant when the items of an order whose stock is committed are edited.
 * Positive = more units must be taken from stock; negative = units go back.
 */
export function stockDelta(
  before: ReadonlyArray<{ variantId: string | null; quantity: number }>,
  after: ReadonlyArray<{ variantId: string | null; quantity: number }>,
): Map<string, number> {
  const delta = new Map<string, number>();
  for (const l of before) if (l.variantId) delta.set(l.variantId, (delta.get(l.variantId) ?? 0) - l.quantity);
  for (const l of after) if (l.variantId) delta.set(l.variantId, (delta.get(l.variantId) ?? 0) + l.quantity);
  for (const [k, v] of delta) if (v === 0) delta.delete(k);
  return delta;
}

/** Timestamp columns stamped when an order enters a status. */
export function statusTimestamps(to: OrderStatus, now: Date): Partial<Record<"confirmedAt" | "shippedAt" | "deliveredAt" | "cancelledAt", Date>> {
  switch (to) {
    case "confirmed":
      return { confirmedAt: now };
    case "shipped":
      return { shippedAt: now };
    case "delivered":
      return { deliveredAt: now };
    case "cancelled":
      return { cancelledAt: now };
    default:
      return {};
  }
}

export type PaymentStatus = "unpaid" | "paid" | "refunded";

/** COD: cash is collected on delivery; a return after delivery is a refund. */
export function paymentStatusAfter(to: OrderStatus, current: PaymentStatus): PaymentStatus {
  if (to === "delivered") return "paid";
  if (to === "returned" && current === "paid") return "refunded";
  return current;
}

/* --------------------------------- search ---------------------------------- */

/** "#1042", "1042", "১০৪২" → 1042 when the query looks like an order number. */
export function parseOrderNumber(q: string): number | null {
  const latin = q.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6)).trim().replace(/^#/, "");
  if (!/^\d{1,9}$/.test(latin)) return null;
  return Number(latin);
}

/** Phone-ish query → digits for a LIKE on the normalized 01XXXXXXXXX column (handles +880 / Bangla digits). */
export function phoneSearchDigits(q: string): string | null {
  const digits = q.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6)).replace(/\D/g, "");
  if (digits.length < 4) return null;
  return digits.startsWith("880") ? digits.slice(2) : digits;
}

/** Dhaka business-day bounds (UTC instants) for YYYY-MM-DD filters. */
export function dhakaDayStart(date: string): Date {
  return new Date(`${date}T00:00:00+06:00`);
}
export function dhakaDayEnd(date: string): Date {
  return new Date(new Date(`${date}T00:00:00+06:00`).getTime() + 86_400_000);
}
