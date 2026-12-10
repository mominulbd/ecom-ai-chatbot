import { Inject, Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { FastifyReply, FastifyRequest } from "fastify";
import { finalize, type Observable } from "rxjs";
import { auditLogs, withWorkspace, type Database } from "@ecom/db";
import type { Logger } from "@ecom/shared";
import { APP_LOGGER } from "../../config/config.module.js";
import { DB } from "../../db/db.module.js";
import { IS_PUBLIC, PLATFORM_ROLES, USER_SCOPE } from "../../common/decorators.js";

/** Repeated reads of the same route within this window are logged once. */
const VIEW_DEDUPE_MS = 60_000;
const MAX_DEDUPE_ENTRIES = 5_000;

/**
 * Global interceptor (registered by AdminModule as APP_INTERCEPTOR):
 * every request a platform admin makes while impersonating a tenant is written to that tenant's audit log
 * (product plan §6.3 #4 "Every page view and action logged. Tenant sees it in their audit log").
 * - reads  -> action "support.viewed" (deduplicated per route per minute)
 * - writes -> action "support.action" (always, with the response status)
 * Logging is best effort and never fails the request.
 */
@Injectable()
export class ImpersonationAuditInterceptor implements NestInterceptor {
  private readonly recentViews = new Map<string, number>();

  constructor(
    private readonly reflector: Reflector,
    @Inject(DB) private readonly db: Database,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== "http") return next.handle();
    const req = context.switchToHttp().getRequest<FastifyRequest>();
    const ctx = req.ctx;
    const imp = ctx?.impersonation;
    const ws = ctx?.workspace;
    if (!imp || !ws || !ctx.user) return next.handle();
    // Only tenant routes: admin-console, user-scope (/me) and public routes are not "inside" the tenant.
    const targets = [context.getHandler(), context.getClass()];
    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets) ||
      this.reflector.getAllAndOverride<boolean>(USER_SCOPE, targets) ||
      this.reflector.getAllAndOverride<unknown>(PLATFORM_ROLES, targets) !== undefined
    ) {
      return next.handle();
    }

    const method = req.method.toUpperCase();
    const route = req.routeOptions?.url ?? req.url.split("?")[0] ?? req.url;
    const isRead = method === "GET" || method === "HEAD";
    if (isRead && !this.shouldLogView(`${imp.id}|${route}`)) return next.handle();

    return next.handle().pipe(
      finalize(() => {
        const reply = context.switchToHttp().getResponse<FastifyReply>();
        void withWorkspace(this.db, ws.id, (tx) =>
          tx.insert(auditLogs).values({
            workspaceId: ws.id,
            actorType: "platform_admin",
            actorUserId: ctx.user?.id ?? null,
            impersonationId: imp.id,
            action: isRead ? "support.viewed" : "support.action",
            targetType: "route",
            targetId: `${method} ${route}`,
            diff: { status: reply.statusCode, mode: imp.mode },
            ip: ctx.ip,
            userAgent: ctx.userAgent,
            requestId: ctx.requestId,
          }),
        ).catch((err: unknown) => {
          this.log.warn({ err: (err as Error).message, impersonationId: imp.id }, "impersonation audit write failed");
        });
      }),
    );
  }

  private shouldLogView(key: string): boolean {
    const now = Date.now();
    const last = this.recentViews.get(key);
    if (last !== undefined && now - last < VIEW_DEDUPE_MS) return false;
    if (this.recentViews.size >= MAX_DEDUPE_ENTRIES) {
      for (const [k, at] of this.recentViews) {
        if (now - at >= VIEW_DEDUPE_MS) this.recentViews.delete(k);
      }
      if (this.recentViews.size >= MAX_DEDUPE_ENTRIES) this.recentViews.clear();
    }
    this.recentViews.set(key, now);
    return true;
  }
}
