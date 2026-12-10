import { Controller, Get } from "@nestjs/common";
import type { EffectiveFlagsResponse } from "@ecom/contracts";
import { CurrentWorkspace } from "../../common/decorators.js";
import type { WorkspaceContext } from "../../common/request-context.js";
import { AdminFlagsService } from "./admin-flags.service.js";

/**
 * GET /api/v1/feature-flags — effective flags for the selected workspace (UI gating).
 * Lives next to the flag editor so evaluation rules (kill switch > override > rollout) stay in one place.
 */
@Controller("feature-flags")
export class FeatureFlagsController {
  constructor(private readonly flags: AdminFlagsService) {}

  @Get()
  async effective(@CurrentWorkspace() ws: WorkspaceContext): Promise<EffectiveFlagsResponse> {
    return { flags: await this.flags.effective(ws.id) };
  }
}
