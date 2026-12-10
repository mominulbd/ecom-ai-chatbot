/**
 * Pure delivery-zone resolution (no DB). Unit-tested in delivery-rules.test.ts.
 *
 * Resolution order for a district code:
 *   1. an active per-district override (kind = district, district = code)
 *   2. inside_dhaka when the district is "dhaka" (and the zone is active)
 *   3. outside_dhaka (when active)
 * Returns null when nothing applies (e.g. the merchant switched off delivery outside Dhaka).
 */
import type { DeliveryZoneKind } from "@ecom/contracts";

export const DHAKA_DISTRICT = "dhaka";

export interface ZoneLike {
  kind: DeliveryZoneKind;
  district: string | null;
  isActive: boolean;
}

export function resolveDeliveryZone<Z extends ZoneLike>(zones: readonly Z[], district: string | null | undefined): Z | null {
  if (!district) return null;
  const override = zones.find((z) => z.kind === "district" && z.district === district && z.isActive);
  if (override) return override;
  if (district === DHAKA_DISTRICT) {
    const inside = zones.find((z) => z.kind === "inside_dhaka" && z.isActive);
    if (inside) return inside;
  }
  return zones.find((z) => z.kind === "outside_dhaka" && z.isActive) ?? null;
}

/** Display order: inside Dhaka, outside Dhaka, then district overrides by name. */
export function sortZones<Z extends ZoneLike & { name: string }>(zones: readonly Z[]): Z[] {
  const rank = (k: DeliveryZoneKind) => (k === "inside_dhaka" ? 0 : k === "outside_dhaka" ? 1 : 2);
  return [...zones].sort((a, b) => rank(a.kind) - rank(b.kind) || a.name.localeCompare(b.name));
}

/** minDays must not exceed maxDays when both are set. */
export function validDayRange(minDays: number | null | undefined, maxDays: number | null | undefined): boolean {
  return minDays == null || maxDays == null || minDays <= maxDays;
}
