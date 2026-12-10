import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { TutorialsModule } from "../tutorials/tutorials.module.js";
import { AdminAiCostService } from "./admin-ai-cost.service.js";
import { AdminFlagsService } from "./admin-flags.service.js";
import { AdminImpersonationService } from "./admin-impersonation.service.js";
import { AdminOpsService } from "./admin-ops.service.js";
import { AdminPlatformService } from "./admin-platform.service.js";
import { AdminTenantsService } from "./admin-tenants.service.js";
import { AdminController } from "./admin.controller.js";
import { FeatureFlagsController } from "./feature-flags.controller.js";
import { ImpersonationAuditInterceptor } from "./impersonation-audit.interceptor.js";

/**
 * Platform admin console API (/api/v1/admin/*) + effective feature flags (/api/v1/feature-flags).
 * Also registers the global interceptor that audits every request made during support impersonation.
 */
@Module({
  imports: [TutorialsModule],
  controllers: [AdminController, FeatureFlagsController],
  providers: [
    AdminTenantsService,
    AdminImpersonationService,
    AdminOpsService,
    AdminAiCostService,
    AdminFlagsService,
    AdminPlatformService,
    { provide: APP_INTERCEPTOR, useClass: ImpersonationAuditInterceptor },
  ],
  exports: [AdminFlagsService],
})
export class AdminModule {}
