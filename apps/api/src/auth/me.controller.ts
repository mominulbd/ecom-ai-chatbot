import { Controller, Get, HttpCode, Inject, Patch, Post } from "@nestjs/common";
import {
  MeResponse,
  SetActiveWorkspaceBody,
  UpdateMeBody,
  type Locale,
  type MeResponse as MeResponseT,
  type SetActiveWorkspaceBody as SetActiveWorkspaceBodyT,
  type UpdateMeBody as UpdateMeBodyT,
} from "@ecom/contracts";
import { and, asc, eq, gt, impersonationSessions, isNull, members, sessions, users, workspaces, type Database } from "@ecom/db";
import { AppError } from "@ecom/shared";
import { DB } from "../db/db.module.js";
import { ReqCtx, UserScope } from "../common/decorators.js";
import { ZBody } from "../common/zod.js";
import { loadPlatformRole } from "../common/guards/platform-admin.guard.js";
import type { RequestContext } from "../common/request-context.js";

/** /api/v1/me — the signed-in user, their workspaces, platform role and impersonation state. */
@Controller("me")
@UserScope()
export class MeController {
  constructor(@Inject(DB) private readonly db: Database) {}

  @Get()
  async me(@ReqCtx() ctx: RequestContext): Promise<MeResponseT> {
    return this.build(ctx);
  }

  @Patch()
  async update(@ReqCtx() ctx: RequestContext, @ZBody(UpdateMeBody) body: UpdateMeBodyT): Promise<MeResponseT> {
    const user = ctx.user!;
    const patch: Partial<typeof users.$inferInsert> = {};
    if (body.name !== undefined) patch.name = body.name;
    if (body.locale !== undefined) patch.locale = body.locale;
    if (body.image !== undefined) patch.image = body.image;
    if (Object.keys(patch).length) {
      await this.db.update(users).set(patch).where(eq(users.id, user.id));
      Object.assign(user, patch);
    }
    return this.build(ctx);
  }

  @Post("active-workspace")
  @HttpCode(200)
  async setActive(@ReqCtx() ctx: RequestContext, @ZBody(SetActiveWorkspaceBody) body: SetActiveWorkspaceBodyT): Promise<MeResponseT> {
    const [member] = await this.db
      .select({ id: members.id })
      .from(members)
      .innerJoin(workspaces, eq(workspaces.id, members.workspaceId))
      .where(and(eq(members.workspaceId, body.workspaceId), eq(members.userId, ctx.user!.id), isNull(workspaces.deletedAt)))
      .limit(1);
    if (!member) throw new AppError("NOT_A_MEMBER", "You are not a member of this workspace");
    await this.db.update(sessions).set({ activeWorkspaceId: body.workspaceId }).where(eq(sessions.id, ctx.session!.id));
    ctx.session!.activeWorkspaceId = body.workspaceId;
    return this.build(ctx);
  }

  private async build(ctx: RequestContext): Promise<MeResponseT> {
    const user = ctx.user!;
    const rows = await this.db
      .select({
        workspaceId: workspaces.id,
        name: workspaces.name,
        slug: workspaces.slug,
        logoUrl: workspaces.logo,
        status: workspaces.status,
        role: members.role,
      })
      .from(members)
      .innerJoin(workspaces, eq(workspaces.id, members.workspaceId))
      .where(and(eq(members.userId, user.id), isNull(workspaces.deletedAt)))
      .orderBy(asc(workspaces.createdAt));

    const platformRole = await loadPlatformRole(this.db, ctx);
    let impersonation: MeResponseT["impersonation"] = null;
    if (platformRole) {
      const [imp] = await this.db
        .select({
          id: impersonationSessions.id,
          workspaceId: impersonationSessions.workspaceId,
          workspaceName: workspaces.name,
          mode: impersonationSessions.mode,
          reason: impersonationSessions.reason,
          expiresAt: impersonationSessions.expiresAt,
        })
        .from(impersonationSessions)
        .innerJoin(workspaces, eq(workspaces.id, impersonationSessions.workspaceId))
        .where(
          and(eq(impersonationSessions.adminUserId, user.id), isNull(impersonationSessions.endedAt), gt(impersonationSessions.expiresAt, new Date())),
        )
        .limit(1);
      if (imp) impersonation = { ...imp, expiresAt: imp.expiresAt.toISOString() };
    }

    const active = ctx.session?.activeWorkspaceId;
    // An active support session pins the impersonated tenant (the admin is usually not a member of it).
    const activeWorkspaceId = impersonation
      ? impersonation.workspaceId
      : active && rows.some((r) => r.workspaceId === active)
        ? active
        : (rows[0]?.workspaceId ?? null);

    return MeResponse.parse({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        image: user.image,
        locale: (user.locale === "en" ? "en" : "bn") satisfies Locale,
        createdAt: user.createdAt.toISOString(),
      },
      workspaces: rows,
      activeWorkspaceId,
      platform: platformRole ? { role: platformRole } : null,
      impersonation,
    });
  }
}
