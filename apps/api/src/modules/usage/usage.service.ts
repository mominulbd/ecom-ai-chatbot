import { Inject, Injectable } from "@nestjs/common";
import { UsageSummary, type UsageSummary as UsageSummaryT } from "@ecom/contracts";
import { and, eq, gte, inArray, lte, sql, usageCounters, withWorkspace, type Database, type Executor } from "@ecom/db";
import { AppError, dhakaDate } from "@ecom/shared";
import { DB } from "../../db/db.module.js";
import { TenantContext } from "../../tenancy/tenant-context.js";

/** Daily per-workspace counters (usage_counters.metric). Day = Asia/Dhaka business day. */
export const USAGE_METRICS = {
  aiReplies: "ai_replies",
  messagesIn: "messages_in",
  messagesOut: "messages_out",
  llmCostUsdMicros: "llm_cost_usd_micros",
} as const;
export type UsageMetric = (typeof USAGE_METRICS)[keyof typeof USAGE_METRICS];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
/** Longest range GET /usage returns (one year + leap day). */
export const USAGE_MAX_RANGE_DAYS = 366;
export const USAGE_DEFAULT_RANGE_DAYS = 30;

/** Adds `days` to a YYYY-MM-DD calendar date. */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Inclusive list of calendar dates from..to. */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/**
 * Atomic upsert-increment of a daily counter. Must run in a transaction scoped to `workspaceId`
 * (withWorkspace / TenantContext.run) or with the system bypass (usage rollup).
 */
export async function incrementUsageCounter(tx: Executor, workspaceId: string, metric: UsageMetric, by = 1, day: string = dhakaDate()): Promise<void> {
  if (!Number.isInteger(by)) throw new Error("usage: increment must be an integer");
  if (by === 0) return;
  await tx
    .insert(usageCounters)
    .values({ workspaceId, day, metric, value: by })
    .onConflictDoUpdate({
      target: [usageCounters.workspaceId, usageCounters.day, usageCounters.metric],
      set: { value: sql`${usageCounters.value} + ${by}`, updatedAt: sql`now()` },
    });
}

/**
 * Usage counting (L1: counting only, no limits enforced). Global provider:
 *
 *   constructor(private readonly usage: UsageService) {}
 *   await this.usage.incrementAiReplies(workspaceId);            // own transaction
 *   await this.usage.increment(ws, "messages_out", 1, { tx });    // inside the caller's tenant transaction
 */
@Injectable()
export class UsageService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly tenant: TenantContext,
  ) {}

  async increment(workspaceId: string, metric: UsageMetric, by = 1, opts: { tx?: Executor; day?: string } = {}): Promise<void> {
    const day = opts.day ?? dhakaDate();
    if (!ISO_DATE_RE.test(day)) throw new Error(`usage: invalid day "${day}"`);
    if (opts.tx) return incrementUsageCounter(opts.tx, workspaceId, metric, by, day);
    await withWorkspace(this.db, workspaceId, (tx) => incrementUsageCounter(tx, workspaceId, metric, by, day));
  }

  /** +1 AI reply for the workspace's current Dhaka day. */
  incrementAiReplies(workspaceId: string, by = 1, opts: { tx?: Executor } = {}): Promise<void> {
    return this.increment(workspaceId, USAGE_METRICS.aiReplies, by, opts);
  }

  /** Value of one metric on one day (default: today in Dhaka). */
  async get(workspaceId: string, metric: UsageMetric, day: string = dhakaDate()): Promise<number> {
    const [row] = await withWorkspace(this.db, workspaceId, (tx) =>
      tx
        .select({ value: usageCounters.value })
        .from(usageCounters)
        .where(and(eq(usageCounters.workspaceId, workspaceId), eq(usageCounters.day, day), eq(usageCounters.metric, metric)))
        .limit(1),
    );
    return Number(row?.value ?? 0);
  }

  /** AI replies sent today (Dhaka day), e.g. for the top bar counter. */
  aiRepliesToday(workspaceId: string): Promise<number> {
    return this.get(workspaceId, USAGE_METRICS.aiReplies);
  }

  /** Per-day values of several metrics for a date range (missing days are zero). */
  async read(workspaceId: string, from: string, to: string, metrics: readonly UsageMetric[]): Promise<Map<string, Record<UsageMetric, number>>> {
    const rows = await withWorkspace(this.db, workspaceId, (tx) =>
      tx
        .select({ day: usageCounters.day, metric: usageCounters.metric, value: usageCounters.value })
        .from(usageCounters)
        .where(
          and(
            eq(usageCounters.workspaceId, workspaceId),
            gte(usageCounters.day, from),
            lte(usageCounters.day, to),
            inArray(usageCounters.metric, [...metrics]),
          ),
        ),
    );
    const byDay = new Map<string, Record<UsageMetric, number>>();
    const empty = () => Object.fromEntries(Object.values(USAGE_METRICS).map((m) => [m, 0])) as Record<UsageMetric, number>;
    for (const day of dateRange(from, to)) byDay.set(day, empty());
    for (const r of rows) {
      const bucket = byDay.get(r.day);
      if (bucket) bucket[r.metric as UsageMetric] = Number(r.value);
    }
    return byDay;
  }

  /** GET /usage for the current workspace. Defaults to the last 30 Dhaka days. */
  async summary(query: { from?: string | undefined; to?: string | undefined }): Promise<UsageSummaryT> {
    const ws = this.tenant.workspaceId;
    const today = dhakaDate();
    const to = query.to ?? (query.from ? minDate(addDays(query.from, USAGE_DEFAULT_RANGE_DAYS - 1), today) : today);
    const from = query.from ?? addDays(to, -(USAGE_DEFAULT_RANGE_DAYS - 1));
    if (from > to) throw AppError.validation({ from: ["`from` must be on or before `to`"] });
    if (dateRange(from, to).length > USAGE_MAX_RANGE_DAYS) throw AppError.validation({ from: [`Range is limited to ${USAGE_MAX_RANGE_DAYS} days`] });

    const metrics = [USAGE_METRICS.aiReplies, USAGE_METRICS.messagesIn, USAGE_METRICS.messagesOut] as const;
    const byDay = await this.read(ws, from, to, metrics);
    const daily = [...byDay.entries()].map(([date, v]) => ({
      date,
      aiReplies: v.ai_replies,
      messagesIn: v.messages_in,
      messagesOut: v.messages_out,
    }));
    const totals = daily.reduce(
      (acc, d) => ({ aiReplies: acc.aiReplies + d.aiReplies, messagesIn: acc.messagesIn + d.messagesIn, messagesOut: acc.messagesOut + d.messagesOut }),
      { aiReplies: 0, messagesIn: 0, messagesOut: 0 },
    );
    return UsageSummary.parse({ from, to, totals, daily });
  }
}

function minDate(a: string, b: string): string {
  return a < b ? a : b;
}
