import { ORDER_STATUS_TRANSITIONS, OrderStatus } from "@ecom/contracts";
import { describe, expect, it } from "vitest";
import {
  assertTransition,
  canTransition,
  computeTotals,
  dhakaDayEnd,
  dhakaDayStart,
  isEditable,
  mergeItems,
  parseOrderNumber,
  paymentStatusAfter,
  phoneSearchDigits,
  statusTimestamps,
  stockDelta,
  stockEffect,
} from "./order-logic.js";

describe("computeTotals", () => {
  it("sums lines, adds delivery and subtracts discount (all poisha)", () => {
    const t = computeTotals({
      lines: [
        { unitPriceMinor: 125_000, quantity: 2 },
        { unitPriceMinor: 45_050, quantity: 1 },
      ],
      deliveryChargeMinor: 7_000,
      discountMinor: 5_000,
    });
    expect(t).toEqual({ subtotalMinor: 295_050, deliveryChargeMinor: 7_000, discountMinor: 5_000, totalMinor: 297_050 });
  });

  it("defaults the discount to zero", () => {
    expect(computeTotals({ lines: [{ unitPriceMinor: 100, quantity: 3 }], deliveryChargeMinor: 13_000 }).totalMinor).toBe(13_300);
  });

  it("allows free delivery", () => {
    expect(computeTotals({ lines: [{ unitPriceMinor: 50_000, quantity: 1 }], deliveryChargeMinor: 0 }).totalMinor).toBe(50_000);
  });

  it("rejects a discount larger than the subtotal", () => {
    expect(() => computeTotals({ lines: [{ unitPriceMinor: 1_000, quantity: 1 }], deliveryChargeMinor: 7_000, discountMinor: 1_001 })).toThrowError(
      expect.objectContaining({ code: "VALIDATION_FAILED", fields: { discountMinor: ["discount_exceeds_subtotal"] } }),
    );
  });

  it("allows a discount equal to the subtotal (delivery still due)", () => {
    expect(computeTotals({ lines: [{ unitPriceMinor: 1_000, quantity: 1 }], deliveryChargeMinor: 7_000, discountMinor: 1_000 }).totalMinor).toBe(7_000);
  });

  it("rejects fractional money and bad quantities", () => {
    expect(() => computeTotals({ lines: [{ unitPriceMinor: 10.5, quantity: 1 }], deliveryChargeMinor: 0 })).toThrow(RangeError);
    expect(() => computeTotals({ lines: [{ unitPriceMinor: 100, quantity: 0 }], deliveryChargeMinor: 0 })).toThrow(RangeError);
    expect(() => computeTotals({ lines: [{ unitPriceMinor: 100, quantity: 1 }], deliveryChargeMinor: -1 })).toThrowError(
      expect.objectContaining({ code: "VALIDATION_FAILED" }),
    );
  });
});

describe("mergeItems", () => {
  it("merges duplicate variants", () => {
    expect(
      mergeItems([
        { variantId: "a", quantity: 1 },
        { variantId: "b", quantity: 2 },
        { variantId: "a", quantity: 3 },
      ]),
    ).toEqual([
      { variantId: "a", quantity: 4 },
      { variantId: "b", quantity: 2 },
    ]);
  });
});

describe("status transitions", () => {
  it("follows ORDER_STATUS_TRANSITIONS exactly", () => {
    for (const from of OrderStatus.options) {
      for (const to of OrderStatus.options) {
        expect(canTransition(from, to)).toBe(ORDER_STATUS_TRANSITIONS[from].includes(to));
      }
    }
  });

  it("allows the COD happy path", () => {
    const path = ["draft", "confirmed", "packed", "shipped", "delivered"] as const;
    for (let i = 1; i < path.length; i++) expect(() => assertTransition(path[i - 1]!, path[i]!)).not.toThrow();
  });

  it("rejects skipping back or leaving terminal states", () => {
    expect(() => assertTransition("shipped", "confirmed")).toThrowError(expect.objectContaining({ code: "INVALID_STATUS_TRANSITION" }));
    expect(() => assertTransition("cancelled", "confirmed")).toThrowError(expect.objectContaining({ code: "INVALID_STATUS_TRANSITION" }));
    expect(() => assertTransition("returned", "delivered")).toThrowError(expect.objectContaining({ code: "INVALID_STATUS_TRANSITION" }));
    expect(() => assertTransition("draft", "shipped")).toThrowError(expect.objectContaining({ code: "INVALID_STATUS_TRANSITION" }));
    expect(() => assertTransition("delivered", "cancelled")).toThrowError(expect.objectContaining({ code: "INVALID_STATUS_TRANSITION" }));
  });

  it("includes allowed targets in the error details", () => {
    try {
      assertTransition("draft", "delivered");
      expect.unreachable();
    } catch (e) {
      expect((e as { details: unknown }).details).toEqual({ from: "draft", to: "delivered", allowed: ["confirmed", "cancelled"] });
    }
  });
});

describe("stockEffect", () => {
  it("deducts when an AI/manual draft is confirmed or an order is created confirmed", () => {
    expect(stockEffect("draft", "confirmed")).toBe("deduct");
    expect(stockEffect(null, "confirmed")).toBe("deduct");
    expect(stockEffect(null, "draft")).toBe("none");
  });

  it("restocks on cancel after confirmation and on return", () => {
    expect(stockEffect("confirmed", "cancelled")).toBe("restock");
    expect(stockEffect("packed", "cancelled")).toBe("restock");
    expect(stockEffect("shipped", "returned")).toBe("restock");
    expect(stockEffect("delivered", "returned")).toBe("restock");
  });

  it("does nothing for drafts cancelled before confirmation or forward moves", () => {
    expect(stockEffect("draft", "cancelled")).toBe("none");
    expect(stockEffect("confirmed", "packed")).toBe("none");
    expect(stockEffect("packed", "shipped")).toBe("none");
    expect(stockEffect("shipped", "delivered")).toBe("none");
  });

  it("every allowed transition has a stock effect consistent with committed states", () => {
    for (const from of OrderStatus.options) {
      for (const to of ORDER_STATUS_TRANSITIONS[from]) {
        const e = stockEffect(from, to);
        if (to === "cancelled" || to === "returned") expect(e === "restock" || from === "draft").toBe(true);
        if (from === "draft" && to === "confirmed") expect(e).toBe("deduct");
      }
    }
  });
});

describe("stockDelta (editing a confirmed order)", () => {
  it("computes net per-variant changes", () => {
    const d = stockDelta(
      [
        { variantId: "a", quantity: 2 },
        { variantId: "b", quantity: 1 },
        { variantId: null, quantity: 5 },
      ],
      [
        { variantId: "a", quantity: 3 },
        { variantId: "c", quantity: 1 },
      ],
    );
    expect(Object.fromEntries(d)).toEqual({ a: 1, b: -1, c: 1 });
  });

  it("drops unchanged lines", () => {
    expect(stockDelta([{ variantId: "a", quantity: 2 }], [{ variantId: "a", quantity: 2 }]).size).toBe(0);
  });
});

describe("side effects", () => {
  it("stamps timestamps per status", () => {
    const now = new Date("2026-12-10T10:00:00Z");
    expect(statusTimestamps("confirmed", now)).toEqual({ confirmedAt: now });
    expect(statusTimestamps("shipped", now)).toEqual({ shippedAt: now });
    expect(statusTimestamps("delivered", now)).toEqual({ deliveredAt: now });
    expect(statusTimestamps("cancelled", now)).toEqual({ cancelledAt: now });
    expect(statusTimestamps("packed", now)).toEqual({});
  });

  it("marks COD paid on delivery and refunded on return after payment", () => {
    expect(paymentStatusAfter("delivered", "unpaid")).toBe("paid");
    expect(paymentStatusAfter("returned", "paid")).toBe("refunded");
    expect(paymentStatusAfter("returned", "unpaid")).toBe("unpaid");
    expect(paymentStatusAfter("shipped", "unpaid")).toBe("unpaid");
  });

  it("only draft/confirmed orders are editable", () => {
    expect(OrderStatus.options.filter(isEditable)).toEqual(["draft", "confirmed"]);
  });
});

describe("search helpers", () => {
  it("parses order numbers in Latin or Bangla digits", () => {
    expect(parseOrderNumber("#1042")).toBe(1042);
    expect(parseOrderNumber("১০৪২")).toBe(1042);
    expect(parseOrderNumber("রহিম")).toBeNull();
  });

  it("normalizes phone queries", () => {
    expect(phoneSearchDigits("+880 1712-345678")).toBe("01712345678");
    expect(phoneSearchDigits("০১৭১২")).toBe("01712");
    expect(phoneSearchDigits("12")).toBeNull();
  });

  it("uses Asia/Dhaka business days", () => {
    expect(dhakaDayStart("2026-12-10").toISOString()).toBe("2026-12-09T18:00:00.000Z");
    expect(dhakaDayEnd("2026-12-10").toISOString()).toBe("2026-12-10T18:00:00.000Z");
  });
});
