import { Controller, Get, Patch } from "@nestjs/common";
import { UpdateAiSettingsBody, type AiSettings } from "@ecom/contracts";
import { Roles } from "../../common/decorators.js";
import { ZBody } from "../../common/zod.js";
import { AiSettingsService } from "./ai-settings.service.js";

/** /api/v1/ai-settings — persona, guardrails and model tier (endpoints.getAiSettings / updateAiSettings). */
@Controller("ai-settings")
export class AiSettingsController {
  constructor(private readonly settings: AiSettingsService) {}

  @Get()
  get(): Promise<AiSettings> {
    return this.settings.get();
  }

  @Patch()
  @Roles("owner", "admin")
  update(@ZBody(UpdateAiSettingsBody) body: UpdateAiSettingsBody): Promise<AiSettings> {
    // GuardrailsPatch has no defaults, so the parsed keys are exactly the ones the client sent.
    const guardrailKeys = Object.keys(body.guardrails ?? {}).filter((k) => (body.guardrails as Record<string, unknown>)[k] !== undefined);
    return this.settings.update(body, guardrailKeys);
  }
}
