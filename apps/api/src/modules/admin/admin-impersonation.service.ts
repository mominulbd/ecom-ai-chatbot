import { Inject, Injectable } from "@nestjs/common";
import type { Impersonation, ImpersonationsResponse, PlatformRole, StartImpersonationBody } from "@ecom/contracts";
import {
  and,
  desc,
  eq,
  gt,
  impersonationSessions,
  isNull,
  or,
  sessions,
  sql,
  users,
  workspaces,
  type Database,
  type Tx,
} from "@ecom/db";
import { AppError } from "@ecom/shared";
import { DB } from "../../db/db.module.js";
import type { RequestContext } from "../../common/request-context.js";
import { loadPlatformRole } from "../../common/guards/platform-admin.guard.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { writeAdminAudit } from "./admin.util.js";

/** How long ended sessions stay in the "recent" list. */
const RECENT_WINDOW_MS = 7 * 86_400_000;

/**
 * Support impersonation (product plan §6.3 #4):
 * - reason required, optional ticket ref, read-only by default ("write" needs super_admin), 15/30/60 minutes
 * - one active session per admin (starting a new one ends the previous)
 * - start/end are written to the TENANT's audit log (tenant-visible), and every request made while
 *   impersonating is audited by ImpersonationAuditInterceptor
 * - the TenantGuard admits the admin into the workspace only while the session is active (not ended, not expired)
 */
@Injectable()
export class AdminImpersonationService {
  constructor(
    private readonly tenant: TenantContext,
    @Inject(DB) private readonly db: Database,
  ) {}

  async start(workspaceId: string, body: StartImpersonationBody, ctx: RequestContext): Promise<Impersonation> {
    const user = ctx.user;
    if (!user) throw AppError.unauthenticated();
    const role: PlatformRole | null = await loadPlatformRole(this.db, ctx);
    if (body.mode === "write" && role !== "super_admin") {
      throw AppError.forbidden("Write-mode impersonation requires super_admin");
    }

    const id = await this.tenant.system(async (tx) => {
      const [ws] = await tx
        .select({ id: workspaces.id, name: workspaces.name })
        .from(workspaces)
        .where(and(eq(workspaces.id, workspaceId), isNull(workspaces.deletedAt)))
        .limit(1);
      if (!ws) throw AppError.notFound("Workspace", workspaceId);

      const now = new Date();
      // End any session this admin still has open (one active impersonation at a time).
      const open = await tx
        .select({ id: impersonationSessions.id, workspaceId: impersonationSessions.workspaceId, startedAt: impersonationSessions.startedAt })
        .from(impersonationSessions)
        .where(and(eq(impersonationSessions.adminUserId, user.id), isNull(impersonationSessions.endedAt), gt(impersonationSessions.expiresAt, now)))
        .for("update");
      for (const prev of open) {
        await tx.update(impersonationSessions).set({ endedAt: now }).where(eq(impersonationSessions.id, prev.id));
        await writeAdminAudit(tx, ctx, {
          workspaceId: prev.workspaceId,
          action: "admin.impersonation_ended",
          targetType: "impersonation",
          targetId: prev.id,
          impersonationId: prev.id,
          diff: { endedBy: "superseded", durationSec: Math.round((now.getTime() - prev.startedAt.getTime()) / 1000) },
        });
      }

      const expiresAt = new Date(now.getTime() + body.durationMin * 60_000);
      const [created] = await tx
        .insert(impersonationSessions)
        .values({
          adminUserId: user.id,
          workspaceId,
          mode: body.mode,
          reason: body.reason,
          ticketRef: body.ticketRef ?? null,
          startedAt: now,
          expiresAt,
        })
        .returning({ id: impersonationSessions.id });
      if (!created) throw new AppError("INTERNAL", "Failed to create impersonation session");

      // Tenant-visible audit entry ("Ecom AI Chat support viewed your workspace ... reason: ...").
      await writeAdminAudit(tx, ctx, {
        workspaceId,
        action: "admin.impersonation_started",
        targetType: "impersonation",
        targetId: created.id,
        impersonationId: created.id,
        reason: body.reason,
        diff: { mode: body.mode, durationMin: body.durationMin, ticketRef: body.ticketRef ?? null, expiresAt: expiresAt.toISOString() },
      });

      // Point the admin's current session at the tenant so the merchant app opens it directly.
      if (ctx.session) {
        await tx.update(sessions).set({ activeWorkspaceId: workspaceId }).where(eq(sessions.id, ctx.session.id));
      }
      return created.id;
    });

    return this.get(id);
  }

  async end(impersonationId: string, ctx: RequestContext): Promise<Impersonation> {
    const user = ctx.user;
    if (!user) throw AppError.unauthenticated();
    const role = await loadPlatformRole(this.db, ctx);

    await this.tenant.system(async (tx) => {
      const [row] = await tx
        .select()
        .from(impersonationSessions)
        .where(eq(impersonationSessions.id, impersonationId))
        .limit(1)
        .for("update");
      if (!row) throw AppError.notFound("Impersonation", impersonationId);
      if (row.adminUserId !== user.id && role !== "super_admin") {
        throw AppError.forbidden("Only the session owner or a super_admin can end this session");
      }
      if (row.endedAt) return; // idempotent
      const now = new Date();
      // An expired session is closed at its expiry time, not now.
      const endedAt = row.expiresAt < now ? row.expiresAt : now;
      await tx.update(impersonationSessions).set({ endedAt }).where(eq(impersonationSessions.id, impersonationId));
      await writeAdminAudit(tx, ctx, {
        workspaceId: row.workspaceId,
        action: "admin.impersonation_ended",
        targetType: "impersonation",
        targetId: row.id,
        impersonationId: row.id,
        diff: {
          endedBy: row.adminUserId === user.id ? "admin" : "super_admin",
          durationSec: Math.round((endedAt.getTime() - row.startedAt.getTime()) / 1000),
        },
      });
      // Leave the tenant: clear the active workspace on the admin's session if it points there.
      if (ctx.session && row.adminUserId === user.id) {
        await tx
          .update(sessions)
          .set({ activeWorkspaceId: null })
          .where(and(eq(sessions.id, ctx.session.id), eq(sessions.activeWorkspaceId, row.workspaceId)));
      }
    });
    return this.get(impersonationId);
  }

  /** Active sessions (all admins) followed by sessions that ended in the last 7 days. */
  async list(): Promise<ImpersonationsResponse> {
    const now = new Date();
    const since = new Date(now.getTime() - RECENT_WINDOW_MS);
    const rows = await this.tenant.system((tx) =>
      this.baseQuery(tx)
        .where(or(and(isNull(impersonationSessions.endedAt), gt(impersonationSessions.expiresAt, since)), gt(impersonationSessions.endedAt, since)))
        .orderBy(sql`(${impersonationSessions.endedAt} is null and ${impersonationSessions.expiresAt} > now()) desc`, desc(impersonationSessions.startedAt))
        .limit(100),
    );
    return { items: rows.map((r) => this.toDto(r, now)) };
  }

  private async get(id: string): Promise<Impersonation> {
    const [row] = await this.tenant.system((tx) => this.baseQuery(tx).where(eq(impersonationSessions.id, id)).limit(1));
    if (!row) throw AppError.notFound("Impersonation", id);
    return this.toDto(row, new Date());
  }

  private baseQuery(tx: Tx) {
    return tx
      .select({
        id: impersonationSessions.id,
        adminId: users.id,
        adminName: users.name,
        adminEmail: users.email,
        workspaceId: impersonationSessions.workspaceId,
        workspaceName: workspaces.name,
        mode: impersonationSessions.mode,
        reason: impersonationSessions.reason,
        ticketRef: impersonationSessions.ticketRef,
        startedAt: impersonationSessions.startedAt,
        expiresAt: impersonationSessions.expiresAt,
        endedAt: impersonationSessions.endedAt,
      })
      .from(impersonationSessions)
      .innerJoin(users, eq(users.id, impersonationSessions.adminUserId))
      .innerJoin(workspaces, eq(workspaces.id, impersonationSessions.workspaceId))
      .$dynamic();
  }

  private toDto(
    r: {
      id: string;
      adminId: string;
      adminName: string;
      adminEmail: string;
      workspaceId: string;
      workspaceName: string;
      mode: "read_only" | "write";
      reason: string;
      ticketRef: string | null;
      startedAt: Date;
      expiresAt: Date;
      endedAt: Date | null;
    },
    now: Date,
  ): Impersonation {
    // Expired-but-not-ended sessions are reported as ended at their expiry.
    const endedAt = r.endedAt ?? (r.expiresAt <= now ? r.expiresAt : null);
    return {
      id: r.id,
      admin: { id: r.adminId, name: r.adminName, email: r.adminEmail },
      workspaceId: r.workspaceId,
      workspaceName: r.workspaceName,
      mode: r.mode,
      reason: r.reason,
      ticketRef: r.ticketRef,
      startedAt: r.startedAt.toISOString(),
      expiresAt: r.expiresAt.toISOString(),
      endedAt: endedAt?.toISOString() ?? null,
    };
  }
}
