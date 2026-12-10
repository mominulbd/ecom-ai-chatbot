import { describe, expect, it } from "vitest";
import { computeTotals } from "../orders/order-logic.js";
import { resolveDeliveryZone, sortZones, validDayRange, type ZoneLike } from "./delivery-rules.js";

const inside = { id: "in", kind: "inside_dhaka", district: null, isActive: true, name: "ঢাকার ভিতরে", chargeMinor: 7_000 } as const;
const outside = { id: "out", kind: "outside_dhaka", district: null, isActive: true, name: "ঢাকার বাইরে", chargeMinor: 13_000 } as const;
const gazipur = { id: "gz", kind: "district", district: "gazipur", isActive: true, name: "গাজীপুর", chargeMinor: 10_000 } as const;
type Z = ZoneLike & { id: string; name: string; chargeMinor: number };
const zones: Z[] = [outside, gazipur, inside];

describe("resolveDeliveryZone", () => {
  it("uses inside Dhaka for dhaka", () => {
    expect(resolveDeliveryZone(zones, "dhaka")?.id).toBe("in");
  });
  it("uses the district override first", () => {
    expect(resolveDeliveryZone(zones, "gazipur")?.id).toBe("gz");
  });
  it("falls back to outside Dhaka", () => {
    expect(resolveDeliveryZone(zones, "sylhet")?.id).toBe("out");
  });
  it("ignores inactive overrides and base zones", () => {
    const z: Z[] = [outside, { ...gazipur, isActive: false }, { ...inside, isActive: false }];
    expect(resolveDeliveryZone(z, "gazipur")?.id).toBe("out");
    expect(resolveDeliveryZone(z, "dhaka")?.id).toBe("out");
  });
  it("returns null when nothing is active or no district is given", () => {
    expect(resolveDeliveryZone([{ ...outside, isActive: false }], "khulna")).toBeNull();
    expect(resolveDeliveryZone(zones, undefined)).toBeNull();
  });
  it("a dhaka override beats inside Dhaka", () => {
    const z: Z[] = [...zones, { ...gazipur, id: "dk", district: "dhaka", chargeMinor: 6_000 }];
    expect(resolveDeliveryZone(z, "dhaka")?.id).toBe("dk");
  });
});

describe("COD totals with resolved delivery charge", () => {
  it("adds the outside-Dhaka charge to a Chattogram order", () => {
    const zone = resolveDeliveryZone(zones, "chattogram")!;
    const totals = computeTotals({ lines: [{ unitPriceMinor: 125_000, quantity: 1 }], deliveryChargeMinor: (zone as Z).chargeMinor });
    expect(totals.totalMinor).toBe(138_000);
  });
});

describe("helpers", () => {
  it("sorts base zones first", () => {
    expect(sortZones(zones).map((z) => z.id)).toEqual(["in", "out", "gz"]);
  });
  it("validates day ranges", () => {
    expect(validDayRange(1, 2)).toBe(true);
    expect(validDayRange(3, 2)).toBe(false);
    expect(validDayRange(null, 2)).toBe(true);
  });
});
