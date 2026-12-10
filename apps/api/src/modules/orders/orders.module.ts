import { Module } from "@nestjs/common";
import { DeliveryModule } from "../delivery/delivery.module.js";
import { OrdersController } from "./orders.controller.js";
import { OrdersService } from "./orders.service.js";

/** COD orders: manual + AI drafts, totals with delivery zones, status transitions with stock effects. */
@Module({
  imports: [DeliveryModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
