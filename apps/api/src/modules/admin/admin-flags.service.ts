import { Injectable } from "@nestjs/common";
import type { FeatureFlag, FeatureFlagsResponse, SetFlagOverrideBody, UpsertFeatureFlagBody } from "@ecom/contracts";
import { and, asc, eq, featureFlagOverrides, featureFlags, inArray, isNull, workspaces, type Tx } from "@ecom/db";
import { AppError } from "@ecom/shared";
import type { RequestContext } from "../../common/request-context.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { writeAdminAudit } from "./admin.util.js";
import { evaluateFlag } from "./flag-eval.js";

@Injectable()
export class AdminFlagsService {
  constructor(private readonly tenant: TenantContext) {}

  async list(): Promise<FeatureFlagsResponse> {
    return this.tenant.system(async (tx) => ({ items: await this.load(tx) }));
  }

  private async load(tx: Tx, keys?: string[]): Promise<FeatureFlag[]> {
    const flags = await tx
      .select()
      .from(featureFlags)
      .where(keys ? inArray(featureFlags.key, keys) : undefined)
      .orderBy(asc(featureFlags.key));
    if (flags.length === 0) return [];
    const overrides = await tx
      .select({
        flagKey: featureFlagOverrides.flagKey,
        workspaceId: featureFlagOverrides.workspaceId,
        workspaceName: workspaces.name,
        enabled: featureFlagOverrides.enabled,
        reason: featureFlagOverrides.reason,
      })
      .from(featureFlagOverrides)
      .innerJoin(workspaces, eq(workspaces.id, featureFlagOverrides.workspaceId))
      .where(
        and(
          inArray(
            featureFlagOverrides.flagKey,
            flags.map((f) => f.key),
          ),
          isNull(workspaces.deletedAt),
        ),
      )
      .orderBy(asc(workspaces.name));
    return flags.map((f) => ({
      key: f.key,
      description: f.description,
      enabled: f.enabled,
      rolloutPercent: f.rolloutPercent,
      isKillSwitch: f.isKillSwitch,
      overrides: overrides
        .filter((o) => o.flagKey === f.key)
        .map((o) => ({ workspaceId: o.workspaceId, workspaceName: o.workspaceName, enabled: o.enabled, reason: o.reason })),
      updatedAt: f.updatedAt.toISOString(),
    }));
  }

  private async one(tx: Tx, key: string): Promise<FeatureFlag> {
    const [flag] = await this.load(tx, [key]);
    if (!flag) throw AppError.notFound("Feature flag", key);
    return flag;
  }

  async upsert(key: string, body: UpsertFeatureFlagBody, ctx: RequestContext): Promise<FeatureFlag> {
    return this.tenant.system(async (tx) => {
      const [before] = await tx.select().from(featureFlags).where(eq(featureFlags.key, key)).limit(1).for("update");
      const values = {
        description: body.description,
        enabled: body.enabled,
        rolloutPercent: body.rolloutPercent,
        isKillSwitch: body.isKillSwitch,
        updatedBy: ctx.user?.id ?? null,
      };
      if (before) {
        await tx.update(featureFlags).set(values).where(eq(featureFlags.key, key));
      } else {
        await tx.insert(featureFlags).values({ key, ...values });
      }
      await writeAdminAudit(tx, ctx, {
        workspaceId: null,
        action: before ? "admin.flag_updated" : "admin.flag_created",
        targetType: "feature_flag",
        targetId: key,
        diff: {
          before: before
            ? { enabled: before.enabled, rolloutPercent: before.rolloutPercent, isKillSwitch: before.isKillSwitch, description: before.description }
            : null,
          after: { enabled: body.enabled, rolloutPercent: body.rolloutPercent, isKillSwitch: body.isKillSwitch, description: body.description },
        },
      });
      return this.one(tx, key);
    });
  }

  async setOverride(key: string, workspaceId: string, body: SetFlagOverrideBody, ctx: RequestContext): Promise<FeatureFlag> {
    return this.tenant.system(async (tx) => {
      const [flag] = await tx.select({ key: featureFlags.key }).from(featureFlags).where(eq(featureFlags.key, key)).limit(1);
      if (!flag) throw AppError.notFound("Feature flag", key);
      const [ws] = await tx
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(and(eq(workspaces.id, workspaceId), isNull(workspaces.deletedAt)))
        .limit(1);
      if (!ws) throw AppError.notFound("Workspace", workspaceId);

      const [before] = await tx
        .select({ enabled: featureFlagOverrides.enabled })
        .from(featureFlagOverrides)
        .where(and(eq(featureFlagOverrides.flagKey, key), eq(featureFlagOverrides.workspaceId, workspaceId)))
        .limit(1);
      await tx
        .insert(featureFlagOverrides)
        .values({ flagKey: key, workspaceId, enabled: body.enabled, reason: body.reason ?? null, updatedBy: ctx.user?.id ?? null })
        .onConflictDoUpdate({
          target: [featureFlagOverrides.flagKey, featureFlagOverrides.workspaceId],
          set: { enabled: body.enabled, reason: body.reason ?? null, updatedBy: ctx.user?.id ?? null, updatedAt: new Date() },
        });
      await writeAdminAudit(tx, ctx, {
        workspaceId: null,
        action: "admin.flag_override_set",
        targetType: "feature_flag",
        targetId: key,
        reason: body.reason ?? null,
        diff: { workspaceId, before: before ? { enabled: before.enabled } : null, after: { enabled: body.enabled } },
      });
      return this.one(tx, key);
    });
  }

  async deleteOverride(key: string, workspaceId: string, ctx: RequestContext): Promise<FeatureFlag> {
    return this.tenant.system(async (tx) => {
      const deleted = await tx
        .delete(featureFlagOverrides)
        .where(and(eq(featureFlagOverrides.flagKey, key), eq(featureFlagOverrides.workspaceId, workspaceId)))
        .returning({ enabled: featureFlagOverrides.enabled });
      if (deleted.length === 0) throw AppError.notFound("Feature flag override", `${key}/${workspaceId}`);
      await writeAdminAudit(tx, ctx, {
        workspaceId: null,
        action: "admin.flag_override_removed",
        targetType: "feature_flag",
        targetId: key,
        diff: { workspaceId, before: { enabled: deleted[0]?.enabled ?? null }, after: null },
      });
      return this.one(tx, key);
    });
  }

  /** Effective flags for one workspace (GET /feature-flags, UI gating). */
  async effective(workspaceId: string): Promise<Record<string, boolean>> {
    return this.tenant.system(async (tx) => {
      const flags = await tx.select().from(featureFlags);
      const overrides = await tx
        .select({ key: featureFlagOverrides.flagKey, enabled: featureFlagOverrides.enabled })
        .from(featureFlagOverrides)
        .where(eq(featureFlagOverrides.workspaceId, workspaceId));
      const ov = new Map(overrides.map((o) => [o.key, o.enabled]));
      return Object.fromEntries(flags.map((f) => [f.key, evaluateFlag(f, workspaceId, ov.get(f.key))]));
    });
  }
}
