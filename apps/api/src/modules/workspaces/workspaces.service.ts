import { Inject, Injectable } from "@nestjs/common";
import {
  BusinessType,
  Workspace,
  type CreateWorkspaceBody,
  type MemberRole,
  type UpdateWorkspaceBody,
  type Workspace as WorkspaceT,
} from "@ecom/contracts";
import {
  and,
  channelConnections,
  conversations,
  count,
  ensureWorkspaceDefaults,
  eq,
  invitations,
  isNull,
  mediaAssets,
  members,
  ne,
  sessions,
  withWorkspace,
  workspaces,
  type Database,
} from "@ecom/db";
import { AppError, randomCode, slugify, uuidv7, type ApiEnv, type Logger } from "@ecom/shared";
import { API_ENV, APP_LOGGER } from "../../config/config.module.js";
import { DB } from "../../db/db.module.js";
import type { RequestContext } from "../../common/request-context.js";
import { RealtimeService } from "../../realtime/realtime.service.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { AuditService, auditDiff } from "../audit/audit.service.js";
import type { DeleteWorkspaceBody } from "@ecom/contracts";

/** Abuse guard: how many (non-deleted) workspaces one user may own. */
export const MAX_OWNED_WORKSPACES = 10;

type WorkspaceRow = typeof workspaces.$inferSelect;

export function toWorkspaceDto(row: WorkspaceRow): WorkspaceT {
  const bt = BusinessType.safeParse(row.businessType);
  return Workspace.parse({
    id: row.id,
    name: row.name,
    slug: row.slug,
    logoUrl: row.logo ?? null,
    businessType: bt.success ? bt.data : null,
    phone: row.phone ?? null,
    timezone: row.timezone,
    defaultLocale: row.defaultLocale === "en" ? "en" : "bn",
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  });
}

function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const e = (err as { cause?: unknown })?.cause ?? err;
  const pg = e as { code?: string; constraint_name?: string; constraint?: string };
  if (pg?.code !== "23505") return false;
  return !constraint || pg.constraint_name === constraint || pg.constraint === constraint;
}

@Injectable()
export class WorkspacesService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(APP_LOGGER) private readonly log: Logger,
    private readonly tenant: TenantContext,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeService,
  ) {}

  /* --------------------------------- create -------------------------------- */

  /** POST /workspaces — onboarding step 1. The caller becomes the owner and the workspace becomes active. */
  async create(ctx: RequestContext, body: CreateWorkspaceBody): Promise<WorkspaceT> {
    const user = ctx.user;
    if (!user) throw AppError.unauthenticated();

    const [owned] = await this.db
      .select({ n: count() })
      .from(members)
      .innerJoin(workspaces, eq(workspaces.id, members.workspaceId))
      .where(and(eq(members.userId, user.id), eq(members.role, "owner"), isNull(workspaces.deletedAt)));
    if ((owned?.n ?? 0) >= MAX_OWNED_WORKSPACES) {
      throw new AppError("FORBIDDEN", `A user can own at most ${MAX_OWNED_WORKSPACES} workspaces`, {
        details: { reason: "workspace_limit", limit: MAX_OWNED_WORKSPACES },
      });
    }

    const base = slugify(body.name);
    for (let attempt = 0; attempt < 6; attempt++) {
      const slug = attempt === 0 ? base : `${base.slice(0, 40)}-${randomCode(5, 0).toLowerCase()}`;
      const id = uuidv7();
      try {
        const row = await withWorkspace(this.db, id, async (tx) => {
          const [ws] = await tx
            .insert(workspaces)
            .values({
              id,
              name: body.name,
              slug,
              businessType: body.businessType,
              phone: body.phone ?? null,
              defaultLocale: body.defaultLocale,
            })
            .returning();
          if (!ws) throw new Error("workspace insert returned no row");
          await tx.insert(members).values({ workspaceId: id, userId: user.id, role: "owner", availability: "online", lastActiveAt: new Date() });
          await ensureWorkspaceDefaults(tx, id, body.name, body.businessType);
          await this.audit.record({ type: "user", userId: user.id }, "workspace.created", { type: "workspace", id }, {
            tx,
            workspaceId: id,
            impersonationId: null,
            diff: { name: body.name, businessType: body.businessType, defaultLocale: body.defaultLocale },
          });
          return ws;
        });

        if (ctx.session) {
          await this.db.update(sessions).set({ activeWorkspaceId: id }).where(eq(sessions.id, ctx.session.id));
          ctx.session.activeWorkspaceId = id;
        }
        this.log.info({ workspaceId: id }, "workspace created");
        return toWorkspaceDto(row);
      } catch (err) {
        if (isUniqueViolation(err, "workspaces_slug_uq")) continue;
        throw err;
      }
    }
    throw AppError.conflict("Could not allocate a unique workspace slug, try again");
  }

  /* ---------------------------------- read --------------------------------- */

  async getCurrent(): Promise<WorkspaceT> {
    return toWorkspaceDto(await this.loadCurrent());
  }

  private async loadCurrent(): Promise<WorkspaceRow> {
    const id = this.tenant.workspaceId;
    const [row] = await this.db
      .select()
      .from(workspaces)
      .where(and(eq(workspaces.id, id), isNull(workspaces.deletedAt)))
      .limit(1);
    if (!row) throw AppError.notFound("Workspace", id);
    return row;
  }

  /* --------------------------------- update -------------------------------- */

  /** PATCH /workspaces/current — profile + business info (settings page and onboarding). */
  async update(body: UpdateWorkspaceBody): Promise<WorkspaceT> {
    const current = await this.loadCurrent();
    const ws = current.id;
    const patch: Partial<typeof workspaces.$inferInsert> = {};
    if (body.name !== undefined) patch.name = body.name;
    if (body.businessType !== undefined) patch.businessType = body.businessType;
    if (body.phone !== undefined) patch.phone = body.phone;
    if (body.defaultLocale !== undefined) patch.defaultLocale = body.defaultLocale;

    const updated = await this.tenant.run(async (tx) => {
      if (body.logoMediaId !== undefined) {
        if (body.logoMediaId === null) {
          patch.logo = null;
        } else {
          const [media] = await tx
            .select()
            .from(mediaAssets)
            .where(and(eq(mediaAssets.workspaceId, ws), eq(mediaAssets.id, body.logoMediaId)))
            .limit(1);
          if (!media) throw AppError.notFound("Media", body.logoMediaId);
          if (media.kind !== "image") throw AppError.validation({ logoMediaId: ["Logo must be an image"] });
          if (media.status !== "ready") throw AppError.validation({ logoMediaId: ["Upload is not complete yet"] });
          patch.logo = this.publicMediaUrl(media.bucket, media.storageKey);
        }
      }
      if (Object.keys(patch).length === 0) return current;

      const [row] = await tx
        .update(workspaces)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(workspaces.id, ws))
        .returning();
      if (!row) throw AppError.notFound("Workspace", ws);

      const diff = auditDiff(current, row, ["name", "businessType", "phone", "defaultLocale", "logo"]);
      if (Object.keys(diff).length > 0) {
        await this.audit.record(null, "workspace.updated", { type: "workspace", id: ws }, { tx, diff });
      }
      return row;
    });

    // Name/logo appear in every member's workspace switcher: hint their clients to refetch /me.
    if (updated.name !== current.name || updated.logo !== current.logo) void this.notifyMembers(ws);
    return toWorkspaceDto(updated);
  }

  /* --------------------------------- delete -------------------------------- */

  /**
   * DELETE /workspaces/current (owner) — soft delete. The workspace disappears for every member immediately,
   * channels stop being processed, pending invitations are cancelled. Data is purged by retention jobs later.
   */
  async remove(body: DeleteWorkspaceBody): Promise<{ ok: true }> {
    const current = await this.loadCurrent();
    if (this.tenant.role !== "owner") throw AppError.forbidden("Only the owner can delete the workspace");
    if (this.tenant.impersonationId) throw AppError.forbidden("Support sessions cannot delete a workspace");
    if (body.confirmName.trim() !== current.name.trim()) {
      throw AppError.validation({ confirmName: ["Workspace name does not match"] }, "Confirmation does not match the workspace name");
    }
    const ws = current.id;
    const memberIds = await this.db.select({ userId: members.userId }).from(members).where(eq(members.workspaceId, ws));

    await this.tenant.run(async (tx) => {
      const now = new Date();
      await tx.update(workspaces).set({ deletedAt: now, updatedAt: now }).where(eq(workspaces.id, ws));
      await tx
        .update(channelConnections)
        .set({ status: "disconnected", aiEnabled: false, disconnectedAt: now, updatedAt: now })
        .where(and(eq(channelConnections.workspaceId, ws), ne(channelConnections.status, "disconnected")));
      await tx
        .update(invitations)
        .set({ status: "canceled", updatedAt: now })
        .where(and(eq(invitations.workspaceId, ws), eq(invitations.status, "pending")));
      await tx.update(sessions).set({ activeWorkspaceId: null }).where(eq(sessions.activeWorkspaceId, ws));
      await this.audit.record(null, "workspace.deleted", { type: "workspace", id: ws }, { tx, diff: { name: current.name, slug: current.slug } });
    });

    this.log.warn({ workspaceId: ws }, "workspace soft-deleted by owner");
    for (const m of memberIds) void this.realtime.publishUser(m.userId, { type: "membership.changed", payload: { workspaceId: ws } });
    return { ok: true };
  }

  /* ---------------------------------- leave -------------------------------- */

  /** POST /workspaces/current/leave — a non-owner member leaves the workspace. */
  async leave(ctx: RequestContext): Promise<{ ok: true }> {
    const user = ctx.user;
    if (!user) throw AppError.unauthenticated();
    if (ctx.impersonation) throw AppError.forbidden("Support sessions cannot leave a workspace");
    const ws = this.tenant.workspaceId;
    const role: MemberRole = this.tenant.role;
    if (role === "owner") {
      throw new AppError("CONFLICT", "The owner cannot leave the workspace; delete it instead", { details: { reason: "owner_cannot_leave" } });
    }

    await this.tenant.run(async (tx) => {
      await tx.delete(members).where(and(eq(members.workspaceId, ws), eq(members.userId, user.id)));
      await tx
        .update(conversations)
        .set({ assigneeUserId: null })
        .where(and(eq(conversations.workspaceId, ws), eq(conversations.assigneeUserId, user.id)));
      await tx
        .update(sessions)
        .set({ activeWorkspaceId: null })
        .where(and(eq(sessions.userId, user.id), eq(sessions.activeWorkspaceId, ws)));
      await this.audit.record(null, "member.left", { type: "member", id: ctx.workspace?.memberId ?? null }, { tx, diff: { userId: user.id, role } });
    });
    if (ctx.session?.activeWorkspaceId === ws) ctx.session.activeWorkspaceId = null;
    void this.realtime.publishUser(user.id, { type: "membership.changed", payload: { workspaceId: ws } });
    return { ok: true };
  }

  /* --------------------------------- helpers ------------------------------- */

  /** Public URL of an uploaded asset (logos must be publicly readable: S3_PUBLIC_URL / R2 public bucket or CDN). */
  private publicMediaUrl(bucket: string, key: string): string {
    const encodedKey = key.split("/").map(encodeURIComponent).join("/");
    if (this.env.S3_PUBLIC_URL) return `${this.env.S3_PUBLIC_URL.replace(/\/$/, "")}/${encodedKey}`;
    const endpoint = this.env.S3_ENDPOINT.replace(/\/$/, "");
    if (this.env.S3_FORCE_PATH_STYLE) return `${endpoint}/${bucket}/${encodedKey}`;
    const u = new URL(endpoint);
    return `${u.protocol}//${bucket}.${u.host}/${encodedKey}`;
  }

  private async notifyMembers(workspaceId: string): Promise<void> {
    try {
      const rows = await this.db.select({ userId: members.userId }).from(members).where(eq(members.workspaceId, workspaceId));
      await Promise.all(rows.map((r) => this.realtime.publishUser(r.userId, { type: "membership.changed", payload: { workspaceId } })));
    } catch (err) {
      this.log.warn({ err }, "failed to notify workspace members");
    }
  }
}
