import { Injectable } from "@nestjs/common";
import type { CreateTagBody, Tag, TagsResponse, UpdateTagBody } from "@ecom/contracts";
import { and, asc, eq, tags } from "@ecom/db";
import { AppError } from "@ecom/shared";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { writeAudit } from "./lib/audit.js";
import { isUniqueViolation } from "./lib/db-errors.js";

type TagRow = typeof tags.$inferSelect;
const toTag = (t: TagRow): Tag => ({ id: t.id, name: t.name, color: t.color, createdAt: t.createdAt.toISOString() });

/** Workspace tag catalog (conversation labels; contacts inherit them through their conversations). */
@Injectable()
export class TagsService {
  constructor(private readonly tenant: TenantContext) {}

  async list(): Promise<TagsResponse> {
    const ws = this.tenant.workspaceId;
    const rows = await this.tenant.run((tx) => tx.select().from(tags).where(eq(tags.workspaceId, ws)).orderBy(asc(tags.name)));
    return { items: rows.map(toTag) };
  }

  async create(body: CreateTagBody): Promise<Tag> {
    const ws = this.tenant.workspaceId;
    return this.tenant.run(async (tx) => {
      const [row] = await tx.insert(tags).values({ workspaceId: ws, name: body.name, color: body.color }).onConflictDoNothing().returning();
      if (!row) throw new AppError("CONFLICT", "A tag with this name already exists", { details: { reason: "tag_name_taken" } });
      return toTag(row);
    });
  }

  async update(tagId: string, body: UpdateTagBody): Promise<Tag> {
    const ws = this.tenant.workspaceId;
    const ctx = this.tenant.request;
    try {
      return await this.tenant.run(async (tx) => {
        const [before] = await tx.select().from(tags).where(and(eq(tags.workspaceId, ws), eq(tags.id, tagId))).limit(1);
        if (!before) throw AppError.notFound("Tag", tagId);
        const patch: Partial<Pick<TagRow, "name" | "color">> = {};
        if (body.name !== undefined) patch.name = body.name;
        if (body.color !== undefined) patch.color = body.color;
        if (Object.keys(patch).length === 0) return toTag(before);
        const [row] = await tx
          .update(tags)
          .set({ ...patch, updatedAt: new Date() })
          .where(and(eq(tags.workspaceId, ws), eq(tags.id, tagId)))
          .returning();
        await writeAudit(tx, ws, ctx, {
          action: "tag.updated",
          targetType: "tag",
          targetId: tagId,
          diff: Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, [before[k as keyof typeof patch], v]])),
        });
        return toTag(row!);
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw new AppError("CONFLICT", "A tag with this name already exists", { details: { reason: "tag_name_taken" } });
      throw err;
    }
  }

  async remove(tagId: string): Promise<{ ok: true }> {
    const ws = this.tenant.workspaceId;
    const ctx = this.tenant.request;
    await this.tenant.run(async (tx) => {
      const [row] = await tx.delete(tags).where(and(eq(tags.workspaceId, ws), eq(tags.id, tagId))).returning();
      if (!row) throw AppError.notFound("Tag", tagId);
      await writeAudit(tx, ws, ctx, { action: "tag.deleted", targetType: "tag", targetId: tagId, diff: { name: [row.name, null] } });
    });
    return { ok: true };
  }
}
