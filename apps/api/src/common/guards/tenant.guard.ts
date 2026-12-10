import { Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { FastifyRequest } from "fastify";
import { WORKSPACE_HEADER, type MemberRole } from "@ecom/contracts";
import { and, asc, eq, gt, impersonationSessions, isNull, members, workspaces, type Database } from "@ecom/db";
import { AppError, isUuid, setLogContext } from "@ecom/shared";
import { DB } from "../../db/db.module.js";
import { IS_PUBLIC, PLATFORM_ROLES, ROLES, USER_SCOPE } from "../decorators.js";
import { loadPlatformRole } from "./platform-admin.guard.js";

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Global guard #3: resolves the workspace for tenant routes.
 *  1. workspace id = X-Workspace-Id header, else the session's active workspace, else the oldest membership
 *  2. membership check (members row) -> role
 *  3. otherwise a platform admin with an active impersonation session for that workspace is allowed
 *     (effective role "owner"; read_only mode blocks non-GET requests)
 *  4. suspended workspaces are rejected (except during impersonation)
 *  5. @Roles(...) is enforced
 * Routes marked @Public, @UserScope or @PlatformAdmin skip workspace resolution, but still get a workspace
 * context when the header is present and valid (best effort).
 */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(DB) private readonly db: Database,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== "http") return true;
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets) ?? false;
    const userScope = this.reflector.getAllAndOverride<boolean>(USER_SCOPE, targets) ?? false;
    const platformRoles = this.reflector.getAllAndOverride<unknown[] | undefined>(PLATFORM_ROLES, targets);
    const roles = this.reflector.getAllAndOverride<MemberRole[] | undefined>(ROLES, targets);
    const optional = isPublic || userScope || platformRoles !== undefined;

    const req = context.switchToHttp().getRequest<FastifyRequest>();
    const ctx = req.ctx;
    if (!ctx.user) {
      if (optional) return true;
      throw AppError.unauthenticated();
    }

    const header = req.headers[WORKSPACE_HEADER];
    let requested = (Array.isArray(header) ? header[0] : header)?.trim() || ctx.session?.activeWorkspaceId || null;
    if (!requested && !optional) {
      // Fallback (same rule as GET /me activeWorkspaceId): the user's oldest workspace membership.
      const [first] = await this.db
        .select({ id: workspaces.id })
        .from(members)
        .innerJoin(workspaces, eq(workspaces.id, members.workspaceId))
        .where(and(eq(members.userId, ctx.user.id), isNull(workspaces.deletedAt)))
        .orderBy(asc(workspaces.createdAt))
        .limit(1);
      requested = first?.id ?? null;
    }
    if (!requested) {
      if (optional) return true;
      throw new AppError("WORKSPACE_REQUIRED", "Select a workspace (X-Workspace-Id header)");
    }
    if (!isUuid(requested)) {
      if (optional) return true;
      throw AppError.badRequest("Invalid X-Workspace-Id");
    }

    const [ws] = await this.db
      .select({ id: workspaces.id, name: workspaces.name, slug: workspaces.slug, status: workspaces.status, deletedAt: workspaces.deletedAt })
      .from(workspaces)
      .where(eq(workspaces.id, requested))
      .limit(1);
    if (!ws || ws.deletedAt) {
      if (optional) return true;
      throw AppError.notFound("Workspace", requested);
    }

    const [member] = await this.db
      .select({ id: members.id, role: members.role })
      .from(members)
      .where(and(eq(members.workspaceId, ws.id), eq(members.userId, ctx.user.id)))
      .limit(1);

    if (member) {
      ctx.workspace = { id: ws.id, name: ws.name, slug: ws.slug, status: ws.status, role: member.role, memberId: member.id };
    } else {
      // Support impersonation by a platform admin.
      const platformRole = await loadPlatformRole(this.db, ctx);
      const [imp] = platformRole
        ? await this.db
            .select({ id: impersonationSessions.id, mode: impersonationSessions.mode, expiresAt: impersonationSessions.expiresAt })
            .from(impersonationSessions)
            .where(
              and(
                eq(impersonationSessions.adminUserId, ctx.user.id),
                eq(impersonationSessions.workspaceId, ws.id),
                isNull(impersonationSessions.endedAt),
                gt(impersonationSessions.expiresAt, new Date()),
              ),
            )
            .limit(1)
        : [];
      if (!imp) {
        if (optional) return true;
        throw new AppError("NOT_A_MEMBER", "You are not a member of this workspace");
      }
      ctx.impersonation = { id: imp.id, mode: imp.mode, expiresAt: imp.expiresAt };
      ctx.workspace = { id: ws.id, name: ws.name, slug: ws.slug, status: ws.status, role: "owner", memberId: null };
      setLogContext({ impersonationId: imp.id });
    }
    setLogContext({ workspaceId: ws.id });

    if (optional) return true;

    if (ctx.impersonation?.mode === "read_only" && !READ_METHODS.has(req.method)) {
      throw new AppError("IMPERSONATION_READ_ONLY", "Support session is read-only");
    }
    if (ws.status === "suspended" && !ctx.impersonation) {
      throw new AppError("WORKSPACE_SUSPENDED", "This workspace is suspended");
    }
    if (roles && roles.length > 0 && !roles.includes(ctx.workspace.role)) {
      throw AppError.forbidden(`Requires role: ${roles.join(", ")}`);
    }
    return true;
  }
}
