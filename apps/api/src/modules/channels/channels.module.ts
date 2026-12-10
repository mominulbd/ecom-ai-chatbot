import { Module } from "@nestjs/common";
import { ChannelHealthService } from "./channel-health.service.js";
import { ChannelsController } from "./channels.controller.js";
import { ChannelsService } from "./channels.service.js";
import { ConnectService } from "./connect.service.js";
import { ConnectStateStore } from "./connect-state.js";
import { META_CHANNELS, metaChannelsProvider } from "./meta.provider.js";

/**
 * Channels: Meta connect flows (Facebook Login for Business, Instagram Login, WhatsApp Embedded Signup),
 * encrypted token storage, disconnect, health checks with auto-resubscribe.
 * Exports ChannelHealthService + META_CHANNELS for reuse (admin console, other modules).
 */
@Module({
  controllers: [ChannelsController],
  providers: [metaChannelsProvider, ConnectStateStore, ChannelsService, ChannelHealthService, ConnectService],
  exports: [META_CHANNELS, ChannelHealthService, ChannelsService],
})
export class ChannelsModule {}
