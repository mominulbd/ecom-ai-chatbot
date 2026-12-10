import { Injectable } from "@nestjs/common";
import {
  TutorialCategory,
  type AddPlatformAdminBody,
  type AdminAuditPage,
  type AdminAuditQuery,
  type AdminTutorial,
  type AdminTutorialsResponse,
  type DataDeletionPage,
  type PlatformAdmin,
  type PlatformAdminsResponse,
  type UpsertTutorialBody,
} from "@ecom/contracts";
import {
  and,
  asc,
  auditLogs,
  dataDeletionRequests,
  desc,
  eq,
  ilike,
  lt,
  or,
  platformAdmins,
  sql,
  tutorials,
  users,
  workspaces,
} from "@ecom/db";
import type { SQL } from "drizzle-orm";
import { AppError } from "@ecom/shared";
import type { RequestContext } from "../../common/request-context.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { toTutorialDto } from "../tutorials/tutorial.mapper.js";
import { TutorialsService } from "../tutorials/tutorials.service.js";
import { decodeKeysetCursor, encodeKeysetCursor, writeAdminAudit } from "./admin.util.js";
import { normalizeVideoUrl } from "./video-url.js";

/** Audit log viewer, platform admin users, tutorials CMS and the data-deletion log. */
@Injectable()
export class AdminPlatformService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly tutorialsList: TutorialsService,
  ) {}

  /* ---------------------------------- audit ---------------------------------- */

  async auditLogs(q: AdminAuditQuery): Promise<AdminAuditPage> {
    const cursor = decodeKeysetCursor(q.cursor);
    const a = auditLogs;
    const conds: (SQL | undefined)[] = [];
    if (q.workspaceId) {
      // Tenant rows plus platform rows that target this workspace (e.g. admin.tenant_viewed).
      conds.push(or(eq(a.workspaceId, q.workspaceId), and(sql`${a.workspaceId} is null`, eq(a.targetId, q.workspaceId))));
    }
    if (q.actorId) conds.push(eq(a.actorUserId, q.actorId));
    if (q.action) conds.push(q.action.includes("*") ? ilike(a.action, q.action.replace(/\*/g, "%")) : eq(a.action, q.action));
    if (cursor) conds.push(or(lt(a.createdAt, cursor.at), and(eq(a.createdAt, cursor.at), lt(a.id, cursor.id))));

    const rows = await this.tenant.system((tx) =>
      tx
        .select({
          id: a.id,
          workspaceId: a.workspaceId,
          workspaceName: workspaces.name,
          actorId: users.id,
          actorName: users.name,
          actorEmail: users.email,
          actorType: a.actorType,
          action: a.action,
          targetType: a.targetType,
          targetId: a.targetId,
          reason: a.reason,
          diff: a.diff,
          ip: a.ip,
          createdAt: a.createdAt,
        })
        .from(a)
        .leftJoin(workspaces, eq(workspaces.id, a.workspaceId))
        .leftJoin(users, eq(users.id, a.actorUserId))
        .where(and(...conds))
        .orderBy(desc(a.createdAt), desc(a.id))
        .limit(q.limit + 1),
    );
    const page = rows.slice(0, q.limit);
    const last = page[page.length - 1];
    return {
      items: page.map((r) => ({
        id: r.id,
        workspaceId: r.workspaceId,
        workspaceName: r.workspaceName ?? null,
        actor: r.actorId ? { id: r.actorId, name: r.actorName ?? "", email: r.actorEmail ?? null } : null,
        actorType: r.actorType,
        action: r.action,
        targetType: r.targetType,
        targetId: r.targetId,
        reason: r.reason,
        diff: r.diff ?? null,
        ip: r.ip,
        createdAt: r.createdAt.toISOString(),
      })),
      nextCursor: rows.length > q.limit && last ? encodeKeysetCursor(last.createdAt, last.id) : null,
    };
  }

  /* ------------------------------ platform admins ------------------------------ */

  async listAdmins(): Promise<PlatformAdminsResponse> {
    const rows = await this.tenant.system((tx) =>
      tx
        .select({
          userId: users.id,
          name: users.name,
          email: users.email,
          role: platformAdmins.role,
          createdAt: platformAdmins.createdAt,
          lastLoginAt: users.lastLoginAt,
        })
        .from(platformAdmins)
        .innerJoin(users, eq(users.id, platformAdmins.userId))
        .orderBy(asc(platformAdmins.createdAt)),
    );
    return { items: rows.map((r) => this.toAdmin(r)) };
  }

  private toAdmin(r: { userId: string; name: string; email: string; role: PlatformAdmin["role"]; createdAt: Date; lastLoginAt: Date | null }): PlatformAdmin {
    return { ...r, createdAt: r.createdAt.toISOString(), lastLoginAt: r.lastLoginAt?.toISOString() ?? null };
  }

  async addAdmin(body: AddPlatformAdminBody, ctx: RequestContext): Promise<PlatformAdmin> {
    return this.tenant.system(async (tx) => {
      const [user] = await tx
        .select({ id: users.id, name: users.name, email: users.email, lastLoginAt: users.lastLoginAt })
        .from(users)
        .where(eq(sql`lower(${users.email})`, body.email.toLowerCase()))
        .limit(1);
      if (!user) throw AppError.notFound("User", body.email);
      const [existing] = await tx.select({ role: platformAdmins.role }).from(platformAdmins).where(eq(platformAdmins.userId, user.id)).limit(1);
      if (existing) throw AppError.conflict(`${body.email} is already a platform admin (${existing.role})`);
      const [row] = await tx
        .insert(platformAdmins)
        .values({ userId: user.id, role: body.role, createdBy: ctx.user?.id ?? null })
        .returning({ createdAt: platformAdmins.createdAt });
      await writeAdminAudit(tx, ctx, {
        workspaceId: null,
        action: "admin.platform_admin_added",
        targetType: "user",
        targetId: user.id,
        diff: { email: user.email, role: body.role },
      });
      return this.toAdmin({ userId: user.id, name: user.name, email: user.email, role: body.role, createdAt: row?.createdAt ?? new Date(), lastLoginAt: user.lastLoginAt });
    });
  }

  async removeAdmin(userId: string, ctx: RequestContext): Promise<{ ok: true }> {
    if (ctx.user?.id === userId) throw AppError.badRequest("You cannot remove your own admin access");
    return this.tenant.system(async (tx) => {
      const [row] = await tx.select({ role: platformAdmins.role }).from(platformAdmins).where(eq(platformAdmins.userId, userId)).limit(1).for("update");
      if (!row) throw AppError.notFound("Platform admin", userId);
      if (row.role === "super_admin") {
        const [{ n } = { n: 0 }] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(platformAdmins)
          .where(eq(platformAdmins.role, "super_admin"));
        if (n <= 1) throw AppError.conflict("Cannot remove the last super_admin");
      }
      await tx.delete(platformAdmins).where(eq(platformAdmins.userId, userId));
      await writeAdminAudit(tx, ctx, {
        workspaceId: null,
        action: "admin.platform_admin_removed",
        targetType: "user",
        targetId: userId,
        diff: { role: row.role },
      });
      return { ok: true as const };
    });
  }

  /* -------------------------------- tutorials CMS ------------------------------- */

  async listTutorials(): Promise<AdminTutorialsResponse> {
    const rows = await this.tenant.system((tx) =>
      tx.select().from(tutorials).orderBy(asc(tutorials.category), asc(tutorials.position), asc(tutorials.createdAt)),
    );
    const now = new Date();
    return { items: rows.flatMap((r) => (TutorialCategory.safeParse(r.category).success ? [this.toAdminTutorial(r, now)] : [])) };
  }

  private toAdminTutorial(r: typeof tutorials.$inferSelect, now: Date): AdminTutorial {
    const base = toTutorialDto(r, now);
    if (!base) throw new AppError("INTERNAL", `Tutorial ${r.id} has an unknown category "${r.category}"`);
    return { ...base, status: r.status, updatedAt: r.updatedAt.toISOString() };
  }

  async createTutorial(body: UpsertTutorialBody, ctx: RequestContext): Promise<AdminTutorial> {
    return this.tenant.system(async (tx) => {
      const [dupe] = await tx.select({ id: tutorials.id }).from(tutorials).where(eq(tutorials.slug, body.slug)).limit(1);
      if (dupe) throw AppError.conflict(`A tutorial with slug "${body.slug}" already exists`);
      const [row] = await tx
        .insert(tutorials)
        .values({
          slug: body.slug,
          titleBn: body.title.bn,
          titleEn: body.title.en,
          descriptionBn: body.description.bn,
          descriptionEn: body.description.en,
          category: body.category,
          videoProvider: body.videoProvider,
          videoUrl: normalizeVideoUrl(body.videoProvider, body.videoUrl),
          thumbnailUrl: body.thumbnailUrl ?? null,
          durationSec: body.durationSec,
          position: body.position,
          placementKey: body.placementKey ?? null,
          status: body.status,
          isNewUntil: body.isNewUntil ? new Date(body.isNewUntil) : null,
        })
        .returning();
      if (!row) throw new AppError("INTERNAL", "Failed to create tutorial");
      await writeAdminAudit(tx, ctx, {
        workspaceId: null,
        action: "admin.tutorial_created",
        targetType: "tutorial",
        targetId: row.id,
        diff: { slug: row.slug, status: row.status },
      });
      this.tutorialsList.invalidate();
      return this.toAdminTutorial(row, new Date());
    });
  }

  async updateTutorial(id: string, body: Partial<UpsertTutorialBody>, ctx: RequestContext): Promise<AdminTutorial> {
    return this.tenant.system(async (tx) => {
      const [before] = await tx.select().from(tutorials).where(eq(tutorials.id, id)).limit(1).for("update");
      if (!before) throw AppError.notFound("Tutorial", id);
      if (body.slug && body.slug !== before.slug) {
        const [dupe] = await tx.select({ id: tutorials.id }).from(tutorials).where(eq(tutorials.slug, body.slug)).limit(1);
        if (dupe) throw AppError.conflict(`A tutorial with slug "${body.slug}" already exists`);
      }
      const provider = body.videoProvider ?? before.videoProvider;
      const patch: Partial<typeof tutorials.$inferInsert> = {};
      if (body.slug !== undefined) patch.slug = body.slug;
      if (body.title) {
        patch.titleBn = body.title.bn;
        patch.titleEn = body.title.en;
      }
      if (body.description) {
        patch.descriptionBn = body.description.bn;
        patch.descriptionEn = body.description.en;
      }
      if (body.category !== undefined) patch.category = body.category;
      if (body.videoProvider !== undefined) patch.videoProvider = body.videoProvider;
      if (body.videoUrl !== undefined || body.videoProvider !== undefined) {
        patch.videoUrl = normalizeVideoUrl(provider, body.videoUrl ?? before.videoUrl);
      }
      if (body.thumbnailUrl !== undefined) patch.thumbnailUrl = body.thumbnailUrl;
      if (body.durationSec !== undefined) patch.durationSec = body.durationSec;
      if (body.position !== undefined) patch.position = body.position;
      if (body.placementKey !== undefined) patch.placementKey = body.placementKey;
      if (body.status !== undefined) patch.status = body.status;
      if (body.isNewUntil !== undefined) patch.isNewUntil = body.isNewUntil ? new Date(body.isNewUntil) : null;
      if (Object.keys(patch).length === 0) return this.toAdminTutorial(before, new Date());

      const [row] = await tx.update(tutorials).set(patch).where(eq(tutorials.id, id)).returning();
      if (!row) throw AppError.notFound("Tutorial", id);
      await writeAdminAudit(tx, ctx, {
        workspaceId: null,
        action: "admin.tutorial_updated",
        targetType: "tutorial",
        targetId: id,
        diff: { fields: Object.keys(patch), before: { status: before.status, slug: before.slug }, after: { status: row.status, slug: row.slug } },
      });
      this.tutorialsList.invalidate();
      return this.toAdminTutorial(row, new Date());
    });
  }

  async deleteTutorial(id: string, ctx: RequestContext): Promise<{ ok: true }> {
    return this.tenant.system(async (tx) => {
      const [row] = await tx.delete(tutorials).where(eq(tutorials.id, id)).returning({ slug: tutorials.slug });
      if (!row) throw AppError.notFound("Tutorial", id);
      await writeAdminAudit(tx, ctx, { workspaceId: null, action: "admin.tutorial_deleted", targetType: "tutorial", targetId: id, diff: { slug: row.slug } });
      this.tutorialsList.invalidate();
      return { ok: true as const };
    });
  }

  /* ------------------------------ data deletion log ----------------------------- */

  async dataDeletionRequests(q: { cursor?: string | undefined; limit: number }): Promise<DataDeletionPage> {
    const cursor = decodeKeysetCursor(q.cursor);
    const d = dataDeletionRequests;
    const rows = await this.tenant.system((tx) =>
      tx
        .select()
        .from(d)
        .where(cursor ? or(lt(d.createdAt, cursor.at), and(eq(d.createdAt, cursor.at), lt(d.id, cursor.id))) : undefined)
        .orderBy(desc(d.createdAt), desc(d.id))
        .limit(q.limit + 1),
    );
    const page = rows.slice(0, q.limit);
    const last = page[page.length - 1];
    return {
      items: page.map((r) => ({
        id: r.id,
        source: r.source,
        providerUserId: r.providerUserId,
        confirmationCode: r.confirmationCode,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
        completedAt: r.completedAt?.toISOString() ?? null,
      })),
      nextCursor: rows.length > q.limit && last ? encodeKeysetCursor(last.createdAt, last.id) : null,
    };
  }
}
