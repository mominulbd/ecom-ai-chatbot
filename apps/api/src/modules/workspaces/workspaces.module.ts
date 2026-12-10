import { Global, Module } from "@nestjs/common";
import { WorkspacesController } from "./workspaces.controller.js";
import { WorkspacesService } from "./workspaces.service.js";

/** Workspaces: create on onboarding, profile/business info, delete, leave. Switching lives in /me/active-workspace. */
@Global()
@Module({
  controllers: [WorkspacesController],
  providers: [WorkspacesService],
  exports: [WorkspacesService],
})
export class WorkspacesModule {}
