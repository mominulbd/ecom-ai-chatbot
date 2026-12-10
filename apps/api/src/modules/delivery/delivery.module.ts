import { Module } from "@nestjs/common";
import { DeliveryController } from "./delivery.controller.js";
import { DeliveryService } from "./delivery.service.js";

/** Delivery zones (inside/outside Dhaka + per-district overrides) and charge resolution. */
@Module({
  controllers: [DeliveryController],
  providers: [DeliveryService],
  exports: [DeliveryService],
})
export class DeliveryModule {}
