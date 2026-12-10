import { Module } from "@nestjs/common";
import { MetaCallbacksController } from "./meta-callbacks.controller.js";
import { MetaCallbacksService } from "./meta-callbacks.service.js";

/** Meta platform callbacks: data deletion (signed_request + status URL/code) and deauthorize. */
@Module({
  controllers: [MetaCallbacksController],
  providers: [MetaCallbacksService],
})
export class MetaCallbacksModule {}
