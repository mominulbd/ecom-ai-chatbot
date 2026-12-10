import { Controller, Get, HttpCode, Inject, Post } from "@nestjs/common";
import {
  RealtimeSubscribeTokenBody,
  parseRtChannel,
  type RealtimeSubscribeTokenBody as RealtimeSubscribeTokenBodyT,
  type RealtimeSubscribeTokenResponse,
  type RealtimeTokenResponse,
} from "@ecom/contracts";
import { and, conversations, eq, gt, impersonationSessions, isNull, members, withSystem, type Database } from "@ecom/db";
import { AppError, isUuid, type ApiEnv } from "@ecom/shared";
import { API_ENV } from "../config/config.module.js";
import { DB } from "../db/db.module.js";
import { ReqCtx, UserScope } from "../common/decorators.js";
import { ZBody } from "../common/zod.js";
import { loadPlatformRole } from "../common/guards/platform-admin.guard.js";
import type { RequestContext } from "../common/request-context.js";
import { RealtimeService } from "./realtime.service.js";

@Controller("realtime")
@UserScope()
export class RealtimeController {
  constructor(
    private readonly realtime: RealtimeService,
    @Inject(DB) private readonly db: Database,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  /** GET /realtime/token — Centrifugo connection token for the signed-in user. */
  @Get("token")
  async token(@ReqCtx() ctx: RequestContext): Promise<RealtimeTokenResponse> {
    const { token, expiresAt } = await this.realtime.connectionToken(ctx.user!.id);
    return { token, url: this.env.CENTRIFUGO_PUBLIC_URL, expiresAt: expiresAt.toISOString() };
  }

  /** POST /realtime/subscribe-token — checks access to the channel, then signs a subscription token. */
  @Post("subscribe-token")
  @HttpCode(200)
  async subscribeToken(
    @ReqCtx() ctx: RequestContext,
    @ZBody(RealtimeSubscribeTokenBody) body: RealtimeSubscribeTokenBodyT,
  ): Promise<RealtimeSubscribeTokenResponse> {
    const userId = ctx.user!.id;
    const parsed = parseRtChannel(body.channel);
    if (!parsed) throw AppError.badRequest("Unknown channel");

    switch (parsed.ns) {
      case "user":
        if (parsed.id !== userId) throw AppError.forbidden();
        break;
      case "admin":
        if (!(await loadPlatformRole(this.db, ctx))) throw AppError.forbidden();
        break;
      case "inbox":
        await this.assertWorkspaceAccess(ctx, parsed.id);
        break;
      case "conv": {
        if (!isUuid(parsed.id)) throw AppError.badRequest("Invalid channel");
        const [conv] = await withSystem(this.db, (tx) =>
          tx.select({ workspaceId: conversations.workspaceId }).from(conversations).where(eq(conversations.id, parsed.id)).limit(1),
        );
        if (!conv) throw AppError.notFound("Conversation", parsed.id);
        await this.assertWorkspaceAccess(ctx, conv.workspaceId);
        break;
      }
    }
    const { token, expiresAt } = await this.realtime.subscriptionToken(userId, body.channel);
    return { token, expiresAt: expiresAt.toISOString() };
  }

  private async assertWorkspaceAccess(ctx: RequestContext, workspaceId: string): Promise<void> {
    if (!isUuid(workspaceId)) throw AppError.badRequest("Invalid channel");
    const userId = ctx.user!.id;
    const [m] = await this.db
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.workspaceId, workspaceId), eq(members.userId, userId)))
      .limit(1);
    if (m) return;
    if (await loadPlatformRole(this.db, ctx)) {
      const [imp] = await this.db
        .select({ id: impersonationSessions.id })
        .from(impersonationSessions)
        .where(
          and(
            eq(impersonationSessions.adminUserId, userId),
            eq(impersonationSessions.workspaceId, workspaceId),
            isNull(impersonationSessions.endedAt),
            gt(impersonationSessions.expiresAt, new Date()),
          ),
        )
        .limit(1);
      if (imp) return;
    }
    throw new AppError("NOT_A_MEMBER", "You are not a member of this workspace");
  }
}
