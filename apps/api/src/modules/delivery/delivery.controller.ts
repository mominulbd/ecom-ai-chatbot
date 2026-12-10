import { Controller, Delete, Get, Patch, Post } from "@nestjs/common";
import {
  CreateDeliveryZoneBody,
  DeliveryZoneParams,
  ResolveDeliveryQuery,
  UpdateDeliveryZoneBody,
  type DeliveryZone,
  type DeliveryZonesResponse,
  type OkResponse,
  type ResolveDeliveryResponse,
} from "@ecom/contracts";
import { Roles } from "../../common/decorators.js";
import { ZBody, ZParams, ZQuery } from "../../common/zod.js";
import { DeliveryService } from "./delivery.service.js";

@Controller("delivery-zones")
export class DeliveryController {
  constructor(private readonly delivery: DeliveryService) {}

  @Get()
  list(): Promise<DeliveryZonesResponse> {
    return this.delivery.list();
  }

  @Get("resolve")
  resolve(@ZQuery(ResolveDeliveryQuery) q: { district: string }): Promise<ResolveDeliveryResponse> {
    return this.delivery.resolve(q.district);
  }

  @Post()
  @Roles("owner", "admin")
  create(@ZBody(CreateDeliveryZoneBody) body: CreateDeliveryZoneBody): Promise<DeliveryZone> {
    return this.delivery.create(body);
  }

  @Patch(":zoneId")
  @Roles("owner", "admin")
  update(@ZParams(DeliveryZoneParams) p: { zoneId: string }, @ZBody(UpdateDeliveryZoneBody) body: UpdateDeliveryZoneBody): Promise<DeliveryZone> {
    return this.delivery.update(p.zoneId, body);
  }

  @Delete(":zoneId")
  @Roles("owner", "admin")
  remove(@ZParams(DeliveryZoneParams) p: { zoneId: string }): Promise<OkResponse> {
    return this.delivery.remove(p.zoneId);
  }
}
