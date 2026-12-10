import { Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { FastifyRequest } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import { AppError, setLogContext } from "@ecom/shared";
import { AUTH } from "../../auth/auth.module.js";
import type { Auth } from "../../auth/auth.js";
import { IS_PUBLIC } from "../decorators.js";

/**
 * Global guard #1: resolves the Better Auth session (cookie) into req.ctx.user / req.ctx.session.
 * @Public() routes skip the requirement but still get the user when a valid session cookie is present.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AUTH) private readonly auth: Auth,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== "http") return true;
    const req = context.switchToHttp().getRequest<FastifyRequest>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()]) ?? false;

    const hasCookie = typeof req.headers.cookie === "string" && req.headers.cookie.length > 0;
    if (hasCookie && !req.ctx.user) {
      const result = await this.auth.api.getSession({ headers: fromNodeHeaders(req.headers) }).catch(() => null);
      if (result?.user && result.session) {
        const u = result.user as typeof result.user & { locale?: string | null };
        const s = result.session as typeof result.session & { activeOrganizationId?: string | null };
        req.ctx.user = {
          id: u.id,
          email: u.email,
          name: u.name,
          image: u.image ?? null,
          emailVerified: u.emailVerified,
          locale: u.locale ?? "bn",
          createdAt: new Date(u.createdAt),
        };
        req.ctx.session = {
          id: s.id,
          userId: s.userId,
          expiresAt: new Date(s.expiresAt),
          activeWorkspaceId: s.activeOrganizationId ?? null,
        };
        setLogContext({ userId: u.id });
      }
    }

    if (isPublic) return true;
    if (!req.ctx.user) throw AppError.unauthenticated();
    return true;
  }
}
