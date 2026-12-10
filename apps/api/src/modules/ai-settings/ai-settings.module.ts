import { Module } from "@nestjs/common";
import { AiSettingsController } from "./ai-settings.controller.js";
import { AiSettingsService } from "./ai-settings.service.js";

/** AI persona, guardrails and model tier (owner/admin can update; every member can read). */
@Module({
  controllers: [AiSettingsController],
  providers: [AiSettingsService],
  exports: [AiSettingsService],
})
export class AiSettingsModule {}
