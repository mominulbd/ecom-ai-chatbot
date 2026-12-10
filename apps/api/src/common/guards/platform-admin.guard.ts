import { Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { FastifyRequest } from "fastify";
import type { PlatformRole } from "@ecom/contracts";
import { eq, platformAdmins, type Database } from "@ecom/db";
import { AppError } from "@ecom/shared";
import { DB } from "../../db/db.module.js";
import { IS_PUBLIC, PLATFORM_ROLES } from "../decorators.js";
import type { RequestContext } from "../request-context.js";

/** Loads (and caches on the request) the platform role of the signed-in user. */
export async function loadPlatformRole(db: Database, ctx: RequestContext): Promise<PlatformRole | null> {
  if (ctx.platformRole !== undefined) return ctx.platformRole;
  if (!ctx.user) return (ctx.platformRole = null);
  const [row] = await db.select({ role: platformAdmins.role }).from(platformAdmins).where(eq(platformAdmins.userId, ctx.user.id)).limit(1);
  ctx.platformRole = row?.role ?? null;
  return ctx.platformRole;
}

/** Global guard #2: enforces @PlatformAdmin(...roles) on admin console routes. */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(DB) private readonly db: Database,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== "http") return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;
    const roles = this.reflector.getAllAndOverride<PlatformRole[] | undefined>(PLATFORM_ROLES, targets);
    if (roles === undefined) return true;

    const req = context.switchToHttp().getRequest<FastifyRequest>();
    const role = await loadPlatformRole(this.db, req.ctx);
    if (!role) throw AppError.forbidden("Platform admin access required");
    if (roles.length > 0 && role !== "super_admin" && !roles.includes(role)) {
      throw AppError.forbidden(`Requires platform role: ${roles.join(", ")}`);
    }
    return true;
  }
}
