import { Global, Module } from "@nestjs/common";
import { UsageController } from "./usage.controller.js";
import { UsageService } from "./usage.service.js";

/**
 * Usage counters (global): inject `UsageService` anywhere to count AI replies / messages per workspace per Dhaka day.
 *   await this.usage.incrementAiReplies(workspaceId);
 */
@Global()
@Module({
  controllers: [UsageController],
  providers: [UsageService],
  exports: [UsageService],
})
export class UsageModule {}
