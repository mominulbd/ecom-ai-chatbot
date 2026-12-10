import { Injectable } from "@nestjs/common";
import {
  CommentReplyDmPlaybookConfig,
  PLAYBOOK_CONFIG_SCHEMAS,
  WelcomePlaybookConfig,
  type Playbook,
  type PlaybookKey,
  type PlaybooksResponse,
  type UpdatePlaybookBody,
} from "@ecom/contracts";
import {
  DEFAULT_COMMENT_REPLY_DM,
  DEFAULT_WELCOME,
  and,
  auditLogs,
  eq,
  max,
  playbookRuns,
  playbooks,
  sql,
  type Tx,
} from "@ecom/db";
import { AppError, issuesToFields } from "@ecom/shared";
import { TenantContext } from "../../tenancy/tenant-context.js";

const KEYS: readonly PlaybookKey[] = ["welcome", "comment_reply_dm"];
const DAY_MS = 86_400_000;

type PlaybookRow = typeof playbooks.$inferSelect;
type Stats = { runs7d: number; lastRunAt: string | null };

/** Trim, collapse whitespace, drop empties and case-insensitive duplicates (Bangla-safe). */
function uniqueTexts(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const v = raw.trim().replace(/\s+/g, " ");
    if (!v) continue;
    const k = v.toLocaleLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(v);
  }
  return out;
}

function normalizeWelcome(c: WelcomePlaybookConfig): WelcomePlaybookConfig {
  const seenPayload = new Set<string>();
  const quickReplies = c.quickReplies
    .map((q) => ({ title: q.title.trim(), payload: q.payload.trim() }))
    .filter((q) => q.title && q.payload && !seenPayload.has(q.payload) && seenPayload.add(q.payload));
  return { ...c, message: c.message.trim(), quickReplies, channels: [...new Set(c.channels)] };
}

function normalizeComment(c: CommentReplyDmPlaybookConfig): CommentReplyDmPlaybookConfig {
  const postScope =
    c.postScope.type === "posts" ? { type: "posts" as const, postIds: [...new Set(c.postScope.postIds.map((p) => p.trim()).filter(Boolean))] } : c.postScope;
  return {
    ...c,
    triggerKeywords: uniqueTexts(c.triggerKeywords),
    postScope,
    publicReplies: uniqueTexts(c.publicReplies),
    privateMessage: c.privateMessage?.trim() ? c.privateMessage.trim() : null,
    channels: [...new Set(c.channels)],
  };
}

/** Parses a stored config; falls back to defaults merged with what is valid so a bad row never breaks the page. */
function readConfig(key: PlaybookKey, raw: unknown): WelcomePlaybookConfig | CommentReplyDmPlaybookConfig {
  if (key === "welcome") {
    const parsed = WelcomePlaybookConfig.safeParse(raw);
    if (parsed.success) return parsed.data;
    const merged = WelcomePlaybookConfig.safeParse({ ...DEFAULT_WELCOME, ...(typeof raw === "object" && raw ? raw : {}) });
    return merged.success ? merged.data : DEFAULT_WELCOME;
  }
  const parsed = CommentReplyDmPlaybookConfig.safeParse(raw);
  if (parsed.success) return parsed.data;
  const merged = CommentReplyDmPlaybookConfig.safeParse({ ...DEFAULT_COMMENT_REPLY_DM, ...(typeof raw === "object" && raw ? raw : {}) });
  return merged.success ? merged.data : DEFAULT_COMMENT_REPLY_DM;
}

function toPlaybook(row: PlaybookRow, stats: Stats): Playbook {
  const updatedAt = row.updatedAt.toISOString();
  if (row.key === "welcome") {
    return { key: "welcome", enabled: row.enabled, config: readConfig("welcome", row.config) as WelcomePlaybookConfig, stats, updatedAt };
  }
  return {
    key: "comment_reply_dm",
    enabled: row.enabled,
    config: readConfig("comment_reply_dm", row.config) as CommentReplyDmPlaybookConfig,
    stats,
    updatedAt,
  };
}

@Injectable()
export class PlaybooksService {
  constructor(private readonly tenant: TenantContext) {}

  async list(): Promise<PlaybooksResponse> {
    const ws = this.tenant.workspaceId;
    return this.tenant.run(async (tx) => {
      const rows = await this.ensureRows(tx, ws);
      const stats = await this.stats(tx, ws);
      const items = KEYS.map((key) => {
        const row = rows.find((r) => r.key === key);
        if (!row) throw new AppError("INTERNAL", `Playbook ${key} missing after ensure`);
        return toPlaybook(row, stats[key]);
      });
      return { items };
    });
  }

  async update(key: PlaybookKey, body: UpdatePlaybookBody): Promise<Playbook> {
    const ws = this.tenant.workspaceId;

    let nextConfig: WelcomePlaybookConfig | CommentReplyDmPlaybookConfig | undefined;
    if (body.config !== undefined) {
      const parsed = PLAYBOOK_CONFIG_SCHEMAS[key].safeParse(body.config);
      if (!parsed.success) {
        const fields = issuesToFields(parsed.error.issues.map((i) => ({ path: ["config", ...i.path], message: i.message })));
        throw new AppError("VALIDATION_FAILED", `Invalid config for playbook ${key}`, { fields });
      }
      nextConfig =
        key === "welcome" ? normalizeWelcome(parsed.data as WelcomePlaybookConfig) : normalizeComment(parsed.data as CommentReplyDmPlaybookConfig);
      if (key === "comment_reply_dm") {
        const c = nextConfig as CommentReplyDmPlaybookConfig;
        if (c.publicReplies.length === 0 && !c.aiPublicReply) {
          throw AppError.validation({ "config.publicReplies": ["at_least_one_reply"] });
        }
        if (c.channels.length === 0) throw AppError.validation({ "config.channels": ["at_least_one_channel"] });
      } else if ((nextConfig as WelcomePlaybookConfig).channels.length === 0) {
        throw AppError.validation({ "config.channels": ["at_least_one_channel"] });
      }
    }

    return this.tenant.run(async (tx) => {
      await this.ensureRows(tx, ws);
      const [current] = await tx
        .select()
        .from(playbooks)
        .where(and(eq(playbooks.workspaceId, ws), eq(playbooks.key, key)))
        .for("update")
        .limit(1);
      if (!current) throw AppError.notFound("Playbook", key);

      const configChanged = nextConfig !== undefined && JSON.stringify(nextConfig) !== JSON.stringify(readConfig(key, current.config));
      const enabledChanged = body.enabled !== undefined && body.enabled !== current.enabled;

      let row = current;
      if (configChanged || enabledChanged) {
        const [updated] = await tx
          .update(playbooks)
          .set({
            ...(enabledChanged ? { enabled: body.enabled } : {}),
            ...(configChanged && nextConfig ? { config: nextConfig as unknown as Record<string, unknown> } : {}),
            updatedAt: new Date(),
          })
          .where(and(eq(playbooks.workspaceId, ws), eq(playbooks.key, key)))
          .returning();
        if (!updated) throw AppError.notFound("Playbook", key);
        row = updated;

        const req = this.tenant.request;
        const impersonationId = this.tenant.impersonationId;
        await tx.insert(auditLogs).values({
          workspaceId: ws,
          actorType: impersonationId ? "platform_admin" : "user",
          actorUserId: req.user?.id ?? null,
          impersonationId,
          action: enabledChanged && !configChanged ? (body.enabled ? "playbook.enabled" : "playbook.disabled") : "playbook.updated",
          targetType: "playbook",
          targetId: key,
          diff: {
            ...(enabledChanged ? { enabled: { from: current.enabled, to: body.enabled } } : {}),
            ...(configChanged ? { configChanged: true } : {}),
          },
          ip: req.ip,
          userAgent: req.userAgent,
          requestId: req.requestId,
        });
      }

      const stats = await this.stats(tx, ws);
      return toPlaybook(row, stats[key]);
    });
  }

  /** Workspaces created before playbooks existed (or after a manual cleanup) get the disabled defaults. */
  private async ensureRows(tx: Tx, ws: string): Promise<PlaybookRow[]> {
    let rows = await tx.select().from(playbooks).where(eq(playbooks.workspaceId, ws));
    if (KEYS.every((k) => rows.some((r) => r.key === k))) return rows;
    await tx
      .insert(playbooks)
      .values([
        { workspaceId: ws, key: "welcome", enabled: false, config: DEFAULT_WELCOME as unknown as Record<string, unknown> },
        { workspaceId: ws, key: "comment_reply_dm", enabled: false, config: DEFAULT_COMMENT_REPLY_DM as unknown as Record<string, unknown> },
      ])
      .onConflictDoNothing();
    rows = await tx.select().from(playbooks).where(eq(playbooks.workspaceId, ws));
    return rows;
  }

  private async stats(tx: Tx, ws: string): Promise<Record<PlaybookKey, Stats>> {
    const since = new Date(Date.now() - 7 * DAY_MS);
    const rows = await tx
      .select({
        key: playbookRuns.playbookKey,
        runs7d: sql<number>`count(*) filter (where ${playbookRuns.createdAt} >= ${since.toISOString()})`.mapWith(Number),
        lastRunAt: max(playbookRuns.createdAt),
      })
      .from(playbookRuns)
      .where(eq(playbookRuns.workspaceId, ws))
      .groupBy(playbookRuns.playbookKey);
    const out: Record<PlaybookKey, Stats> = {
      welcome: { runs7d: 0, lastRunAt: null },
      comment_reply_dm: { runs7d: 0, lastRunAt: null },
    };
    for (const r of rows) {
      out[r.key] = { runs7d: r.runs7d, lastRunAt: r.lastRunAt ? new Date(r.lastRunAt).toISOString() : null };
    }
    return out;
  }
}
