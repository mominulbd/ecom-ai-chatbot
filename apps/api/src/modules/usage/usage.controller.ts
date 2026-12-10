import { Controller, Get } from "@nestjs/common";
import type { z } from "zod";
import { UsageQuery, type UsageSummary } from "@ecom/contracts";
import { Roles } from "../../common/decorators.js";
import { ZQuery } from "../../common/zod.js";
import { UsageService } from "./usage.service.js";

/** GET /api/v1/usage — AI replies / messages per Dhaka day (owners and admins). */
@Controller("usage")
export class UsageController {
  constructor(private readonly usage: UsageService) {}

  @Get()
  @Roles("owner", "admin")
  summary(@ZQuery(UsageQuery) query: z.infer<typeof UsageQuery>): Promise<UsageSummary> {
    return this.usage.summary(query);
  }
}
