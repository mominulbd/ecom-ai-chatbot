import { Inject, Injectable } from "@nestjs/common";
import { Guardrails, type AiSettings, type UpdateAiSettingsBody } from "@ecom/contracts";
import { loadAiSettings, toAiSettings } from "@ecom/ai";
import { aiSettings, auditLogs, eq, workspaces, ensureWorkspaceDefaults } from "@ecom/db";
import { AppError, type Logger } from "@ecom/shared";
import { APP_LOGGER } from "../../config/config.module.js";
import { TenantContext } from "../../tenancy/tenant-context.js";

/** Long free-text fields are recorded in the audit diff as "changed" only (no content). */
const TEXT_FIELDS = new Set(["businessDescription", "customInstructions", "disclosureText"]);

@Injectable()
export class AiSettingsService {
  constructor(
    private readonly tenant: TenantContext,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {}

  async get(): Promise<AiSettings> {
    const ws = this.tenant.workspaceId;
    return this.tenant.run(async (tx) => {
      const found = await loadAiSettings(tx, ws);
      if (found) return found;
      // Self-heal: every workspace should have defaults (ensureWorkspaceDefaults is idempotent).
      const [w] = await tx.select({ name: workspaces.name }).from(workspaces).where(eq(workspaces.id, ws)).limit(1);
      if (!w) throw AppError.notFound("Workspace", ws);
      await ensureWorkspaceDefaults(tx, ws, w.name);
      this.log.warn({ workspaceId: ws }, "ai_settings row was missing; defaults created");
      const created = await loadAiSettings(tx, ws);
      if (!created) throw AppError.notFound("AI settings");
      return created;
    });
  }

  async update(body: UpdateAiSettingsBody, guardrailKeys: string[] = Object.keys(body.guardrails ?? {})): Promise<AiSettings> {
    const ws = this.tenant.workspaceId;
    const ctx = this.tenant.request;
    const userId = this.tenant.userId;
    const impersonationId = this.tenant.impersonationId;

    return this.tenant.run(async (tx) => {
      const [row] = await tx.select().from(aiSettings).where(eq(aiSettings.workspaceId, ws)).limit(1).for("update");
      if (!row) throw AppError.notFound("AI settings");
      const current = toAiSettings(row);

      const guardrails = body.guardrails ? Guardrails.parse({ ...current.guardrails, ...pick(body.guardrails, guardrailKeys) }) : current.guardrails;
      if (guardrails.blockedTopics.some((b) => guardrails.allowedTopics.includes(b))) {
        throw AppError.validation({ "guardrails.blockedTopics": ["A topic cannot be both allowed and blocked"] });
      }
      const channels = body.channels ? { ...current.channels, ...body.channels } : current.channels;

      const patch: Partial<typeof aiSettings.$inferInsert> = { updatedBy: userId, updatedAt: new Date() };
      const diff: Record<string, unknown> = {};
      const set = <K extends keyof AiSettings & keyof typeof aiSettings.$inferInsert>(key: K, value: AiSettings[K] | undefined) => {
        if (value === undefined) return;
        if (JSON.stringify(value) === JSON.stringify(current[key])) return;
        (patch as Record<string, unknown>)[key] = value;
        diff[key] = TEXT_FIELDS.has(key) ? { changed: true } : { from: current[key], to: value };
      };

      set("enabled", body.enabled);
      set("businessName", body.businessName);
      set("businessType", body.businessType);
      set("businessDescription", body.businessDescription);
      set("tone", body.tone);
      set("honorific", body.honorific);
      set("replyLanguage", body.replyLanguage);
      set("customInstructions", body.customInstructions);
      set("disclosureText", body.disclosureText);
      set("modelTier", body.modelTier);
      set("voiceNotesEnabled", body.voiceNotesEnabled);
      set("commentsEnabled", body.commentsEnabled);
      if (body.guardrails) set("guardrails", guardrails);
      if (body.channels) set("channels", channels);

      if (!Object.keys(diff).length) return current;

      const [updated] = await tx.update(aiSettings).set(patch).where(eq(aiSettings.workspaceId, ws)).returning();
      await tx.insert(auditLogs).values({
        workspaceId: ws,
        actorType: impersonationId ? "platform_admin" : "user",
        actorUserId: userId,
        impersonationId,
        action: "ai_settings.updated",
        targetType: "ai_settings",
        targetId: ws,
        diff,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      });
      return toAiSettings(updated!);
    });
  }
}

/** Only the keys the client actually sent (and that parsed to a defined value). */
function pick<T extends Record<string, unknown>>(o: T, keys: string[]): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([k, v]) => keys.includes(k) && v !== undefined)) as Partial<T>;
}
