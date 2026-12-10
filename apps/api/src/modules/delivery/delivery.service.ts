import { Injectable } from "@nestjs/common";
import { findDistrict, type CreateDeliveryZoneBody, type DeliveryZone, type DeliveryZonesResponse, type ResolveDeliveryResponse, type UpdateDeliveryZoneBody } from "@ecom/contracts";
import { and, deliveryZones, eq, type Tx } from "@ecom/db";
import { AppError } from "@ecom/shared";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { isUniqueViolation, writeAudit } from "../catalog/commerce-shared.js";
import { resolveDeliveryZone, sortZones, validDayRange } from "./delivery-rules.js";

type ZoneRow = typeof deliveryZones.$inferSelect;

export function zoneDto(z: ZoneRow): DeliveryZone {
  return {
    id: z.id,
    kind: z.kind,
    district: z.district,
    name: z.name,
    chargeMinor: z.chargeMinor,
    minDays: z.minDays,
    maxDays: z.maxDays,
    isActive: z.isActive,
    updatedAt: z.updatedAt.toISOString(),
  };
}

/**
 * Delivery zones: one inside_dhaka + one outside_dhaka row per workspace (seeded by ensureWorkspaceDefaults)
 * plus per-district overrides. Only district overrides can be created or deleted; the two base zones can be
 * edited (charge, days, name) or switched off.
 */
@Injectable()
export class DeliveryService {
  constructor(private readonly tenant: TenantContext) {}

  async list(): Promise<DeliveryZonesResponse> {
    const rows = await this.tenant.run((tx) => this.zones(tx));
    return { items: sortZones(rows).map(zoneDto) };
  }

  /** All zones of the current workspace (inside a tenant transaction). */
  zones(tx: Tx): Promise<ZoneRow[]> {
    return tx.select().from(deliveryZones).where(eq(deliveryZones.workspaceId, this.tenant.workspaceId));
  }

  /** Zone for a district (override > inside/outside Dhaka) or null. */
  async resolveIn(tx: Tx, district: string | null | undefined): Promise<ZoneRow | null> {
    return resolveDeliveryZone(await this.zones(tx), district);
  }

  async zoneById(tx: Tx, zoneId: string): Promise<ZoneRow> {
    const [z] = await tx
      .select()
      .from(deliveryZones)
      .where(and(eq(deliveryZones.workspaceId, this.tenant.workspaceId), eq(deliveryZones.id, zoneId)))
      .limit(1);
    if (!z) throw AppError.notFound("Delivery zone", zoneId);
    return z;
  }

  async resolve(district: string): Promise<ResolveDeliveryResponse> {
    const zone = await this.tenant.run((tx) => this.resolveIn(tx, district));
    if (!zone) {
      throw new AppError("NOT_FOUND", `No active delivery zone covers ${district}`, { details: { entity: "DeliveryZone", reason: "NO_DELIVERY_ZONE", district } });
    }
    return { zone: zoneDto(zone) };
  }

  async create(body: CreateDeliveryZoneBody): Promise<DeliveryZone> {
    if (!validDayRange(body.minDays, body.maxDays)) throw AppError.validation({ maxDays: ["max_days_before_min_days"] });
    const info = findDistrict(body.district);
    try {
      return await this.tenant.run(async (tx) => {
        const [z] = await tx
          .insert(deliveryZones)
          .values({
            workspaceId: this.tenant.workspaceId,
            kind: "district",
            district: body.district,
            name: body.name?.trim() || info?.bn || body.district,
            chargeMinor: body.chargeMinor,
            minDays: body.minDays ?? null,
            maxDays: body.maxDays ?? null,
          })
          .returning();
        if (!z) throw new Error("zone insert failed");
        await writeAudit(tx, this.tenant, {
          action: "delivery_zone.created",
          targetType: "delivery_zone",
          targetId: z.id,
          diff: { district: body.district, chargeMinor: body.chargeMinor },
        });
        return zoneDto(z);
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw AppError.conflict("This district already has its own charge", { reason: "ZONE_EXISTS", district: body.district });
      throw err;
    }
  }

  async update(zoneId: string, body: UpdateDeliveryZoneBody): Promise<DeliveryZone> {
    return this.tenant.run(async (tx) => {
      const current = await this.zoneById(tx, zoneId);
      const minDays = body.minDays !== undefined ? body.minDays : current.minDays;
      const maxDays = body.maxDays !== undefined ? body.maxDays : current.maxDays;
      if (!validDayRange(minDays, maxDays)) throw AppError.validation({ maxDays: ["max_days_before_min_days"] });

      const set: Partial<typeof deliveryZones.$inferInsert> = { updatedAt: new Date() };
      if (body.name !== undefined && body.name.trim()) set.name = body.name.trim();
      if (body.chargeMinor !== undefined) set.chargeMinor = body.chargeMinor;
      if (body.minDays !== undefined) set.minDays = body.minDays;
      if (body.maxDays !== undefined) set.maxDays = body.maxDays;
      if (body.isActive !== undefined) set.isActive = body.isActive;
      const [z] = await tx
        .update(deliveryZones)
        .set(set)
        .where(and(eq(deliveryZones.workspaceId, this.tenant.workspaceId), eq(deliveryZones.id, zoneId)))
        .returning();
      if (!z) throw AppError.notFound("Delivery zone", zoneId);
      await writeAudit(tx, this.tenant, {
        action: "delivery_zone.updated",
        targetType: "delivery_zone",
        targetId: zoneId,
        diff: {
          kind: current.kind,
          before: { chargeMinor: current.chargeMinor, isActive: current.isActive, minDays: current.minDays, maxDays: current.maxDays },
          after: { chargeMinor: z.chargeMinor, isActive: z.isActive, minDays: z.minDays, maxDays: z.maxDays },
        },
      });
      return zoneDto(z);
    });
  }

  async remove(zoneId: string): Promise<{ ok: true }> {
    await this.tenant.run(async (tx) => {
      const current = await this.zoneById(tx, zoneId);
      if (current.kind !== "district") {
        throw new AppError("CONFLICT", "Inside/outside Dhaka zones cannot be deleted; switch them off instead", { details: { reason: "BASE_ZONE" } });
      }
      await tx.delete(deliveryZones).where(and(eq(deliveryZones.workspaceId, this.tenant.workspaceId), eq(deliveryZones.id, zoneId)));
      await writeAudit(tx, this.tenant, {
        action: "delivery_zone.deleted",
        targetType: "delivery_zone",
        targetId: zoneId,
        diff: { district: current.district, chargeMinor: current.chargeMinor },
      });
    });
    return { ok: true };
  }
}
