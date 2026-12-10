import { SetMetadata, createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import type { MemberRole, PlatformRole } from "@ecom/contracts";
import { AppError } from "@ecom/shared";
import type { AuthSession, AuthUser, RequestContext, WorkspaceContext } from "./request-context.js";

export const IS_PUBLIC = "ecom:isPublic";
export const USER_SCOPE = "ecom:userScope";
export const ROLES = "ecom:roles";
export const PLATFORM_ROLES = "ecom:platformRoles";

/**
 * Access levels (mirror `access` in the contracts endpoints map):
 * - @Public()              no session required
 * - @UserScope()           signed-in user, no workspace required (e.g. /me, POST /workspaces)
 * - (default)              signed-in member of the workspace selected by X-Workspace-Id / active workspace
 * - @Roles("owner","admin") workspace route restricted to these member roles
 * - @PlatformAdmin(...)    platform admin console route (optionally restricted to platform roles); no workspace
 */
export const Public = () => SetMetadata(IS_PUBLIC, true);
export const UserScope = () => SetMetadata(USER_SCOPE, true);
export const Roles = (...roles: MemberRole[]) => SetMetadata(ROLES, roles);
/** Marks a route as platform-admin only. With no args any platform role is accepted. */
export const PlatformAdmin = (...roles: PlatformRole[]) => SetMetadata(PLATFORM_ROLES, roles);

function req(ctx: ExecutionContext): FastifyRequest {
  return ctx.switchToHttp().getRequest<FastifyRequest>();
}

/** The signed-in user (throws if absent — use only on authenticated routes). */
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const user = req(ctx).ctx?.user;
  if (!user) throw AppError.unauthenticated();
  return user;
});

export const CurrentSession = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthSession => {
  const session = req(ctx).ctx?.session;
  if (!session) throw AppError.unauthenticated();
  return session;
});

/** The resolved workspace (throws if the route has no workspace context). */
export const CurrentWorkspace = createParamDecorator((_: unknown, ctx: ExecutionContext): WorkspaceContext => {
  const ws = req(ctx).ctx?.workspace;
  if (!ws) throw new AppError("WORKSPACE_REQUIRED", "This endpoint requires a workspace (X-Workspace-Id header)");
  return ws;
});

/** Full request context (requestId, ip, user, workspace, impersonation...). */
export const ReqCtx = createParamDecorator((_: unknown, ctx: ExecutionContext): RequestContext => req(ctx).ctx);
