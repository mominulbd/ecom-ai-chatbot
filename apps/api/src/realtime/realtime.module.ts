import { Global, Module } from "@nestjs/common";
import { RealtimeController } from "./realtime.controller.js";
import { RealtimeService } from "./realtime.service.js";

/** Global: inject RealtimeService anywhere to publish inbox/conversation/user/admin events. */
@Global()
@Module({
  controllers: [RealtimeController],
  providers: [RealtimeService],
  exports: [RealtimeService],
})
export class RealtimeModule {}
