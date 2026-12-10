import { Controller, Delete, Get, HttpCode, Patch, Post } from "@nestjs/common";
import {
  CreateWorkspaceBody,
  DeleteWorkspaceBody,
  UpdateWorkspaceBody,
  type CreateWorkspaceBody as CreateWorkspaceBodyT,
  type DeleteWorkspaceBody as DeleteWorkspaceBodyT,
  type OkResponse,
  type UpdateWorkspaceBody as UpdateWorkspaceBodyT,
  type Workspace,
} from "@ecom/contracts";
import { ReqCtx, Roles, UserScope } from "../../common/decorators.js";
import type { RequestContext } from "../../common/request-context.js";
import { ZBody } from "../../common/zod.js";
import { WorkspacesService } from "./workspaces.service.js";

/** /api/v1/workspaces — create (onboarding), read/update the current workspace, delete, leave. */
@Controller("workspaces")
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Post()
  @UserScope()
  create(@ReqCtx() ctx: RequestContext, @ZBody(CreateWorkspaceBody) body: CreateWorkspaceBodyT): Promise<Workspace> {
    return this.workspaces.create(ctx, body);
  }

  @Get("current")
  get(): Promise<Workspace> {
    return this.workspaces.getCurrent();
  }

  @Patch("current")
  @Roles("owner", "admin")
  update(@ZBody(UpdateWorkspaceBody) body: UpdateWorkspaceBodyT): Promise<Workspace> {
    return this.workspaces.update(body);
  }

  /** endpoints.deleteWorkspace */
  @Delete("current")
  @Roles("owner")
  remove(@ZBody(DeleteWorkspaceBody) body: DeleteWorkspaceBodyT): Promise<OkResponse> {
    return this.workspaces.remove(body);
  }

  /** endpoints.leaveWorkspace */
  @Post("current/leave")
  @HttpCode(200)
  leave(@ReqCtx() ctx: RequestContext): Promise<OkResponse> {
    return this.workspaces.leave(ctx);
  }
}
