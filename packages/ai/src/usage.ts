import { and, desc, eq, gt, isNull, lte, modelPrices, llmUsage, or, sql, usageCounters, withWorkspace, type Database } from "@ecom/db";
import { dhakaDate, type Logger } from "@ecom/shared";

/** llm_usage.purpose values written by this package. */
export type UsagePurpose = "reply" | "classify" | "summarize" | "embed" | "transcribe" | "verify" | "test_lab" | "comment";

export interface UsageRecord {
  workspaceId: string;
  conversationId?: string | null;
  messageId?: string | null;
  purpose: UsagePurpose;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  audioSeconds: number;
  latencyMs: number;
  success: boolean;
  error?: string | null;
  isReply?: boolean;
}

interface PriceRow {
  inputPerMTokUsdMicros: number;
  outputPerMTokUsdMicros: number;
  cachedInputPerMTokUsdMicros: number | null;
  perAudioMinuteUsdMicros: number | null;
}

const PRICE_TTL_MS = 5 * 60_000;

/** Reads model_prices (platform table, versioned by effective_from) with a small in-process cache. */
export class PriceBook {
  private readonly cache = new Map<string, { at: number; price: PriceRow | null }>();

  constructor(
    private readonly db: Database,
    private readonly log?: Logger,
  ) {}

  async get(spec: { provider: string; model: string }): Promise<PriceRow | null> {
    const key = `${spec.provider}:${spec.model}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < PRICE_TTL_MS) return hit.price;
    const now = new Date();
    try {
      const rows = await this.db
        .select({
          inputPerMTokUsdMicros: modelPrices.inputPerMTokUsdMicros,
          outputPerMTokUsdMicros: modelPrices.outputPerMTokUsdMicros,
          cachedInputPerMTokUsdMicros: modelPrices.cachedInputPerMTokUsdMicros,
          perAudioMinuteUsdMicros: modelPrices.perAudioMinuteUsdMicros,
        })
        .from(modelPrices)
        .where(
          and(
            eq(modelPrices.provider, spec.provider),
            eq(modelPrices.model, spec.model),
            lte(modelPrices.effectiveFrom, now),
            or(isNull(modelPrices.effectiveTo), gt(modelPrices.effectiveTo, now)),
          ),
        )
        .orderBy(desc(modelPrices.effectiveFrom))
        .limit(1);
      const price = rows[0] ?? null;
      if (!price) this.log?.warn({ model: key }, "no model_prices row; LLM cost recorded as 0");
      this.cache.set(key, { at: Date.now(), price });
      return price;
    } catch (err) {
      this.log?.warn({ err: (err as Error).message, model: key }, "model price lookup failed");
      return null;
    }
  }
}

/** Cost in integer micro-USD. Cached input tokens are billed at the cached rate (or full rate if unknown). */
export function computeCostMicros(price: PriceRow | null, u: Pick<UsageRecord, "inputTokens" | "outputTokens" | "cachedInputTokens" | "audioSeconds">): number {
  if (!price) return 0;
  const cached = Math.min(u.cachedInputTokens, u.inputTokens);
  const uncached = u.inputTokens - cached;
  const cachedRate = price.cachedInputPerMTokUsdMicros ?? price.inputPerMTokUsdMicros;
  const tokens = (uncached * price.inputPerMTokUsdMicros + cached * cachedRate + u.outputTokens * price.outputPerMTokUsdMicros) / 1_000_000;
  const audio = price.perAudioMinuteUsdMicros ? (u.audioSeconds / 60) * price.perAudioMinuteUsdMicros : 0;
  return Math.round(tokens + audio);
}

/** Receives usage rows. The default sink writes immediately; the agent turn buffers to set is_reply at the end. */
export interface UsageSink {
  record(rec: UsageRecord): void | Promise<void>;
}

/** Writes llm_usage (+ live usage_counters llm_cost_usd_micros increment) inside the tenant transaction. */
export class UsageWriter implements UsageSink {
  constructor(
    private readonly db: Database,
    private readonly prices: PriceBook,
    private readonly log?: Logger,
  ) {}

  async record(rec: UsageRecord): Promise<void> {
    await this.writeMany([rec]);
  }

  async writeMany(records: UsageRecord[]): Promise<void> {
    if (!records.length) return;
    const byWs = new Map<string, UsageRecord[]>();
    for (const r of records) byWs.set(r.workspaceId, [...(byWs.get(r.workspaceId) ?? []), r]);
    for (const [workspaceId, recs] of byWs) {
      try {
        const rows = await Promise.all(
          recs.map(async (r) => ({
            workspaceId,
            conversationId: r.conversationId ?? null,
            messageId: r.messageId ?? null,
            purpose: r.purpose,
            provider: r.provider,
            model: r.model,
            inputTokens: r.inputTokens,
            outputTokens: r.outputTokens,
            cachedInputTokens: r.cachedInputTokens,
            audioSeconds: Math.round(r.audioSeconds),
            costUsdMicros: r.success || r.inputTokens || r.outputTokens ? computeCostMicros(await this.prices.get(r), r) : 0,
            latencyMs: r.latencyMs,
            success: r.success,
            error: r.error ? r.error.slice(0, 1000) : null,
            isReply: r.isReply ?? false,
          })),
        );
        const totalCost = rows.reduce((s, r) => s + r.costUsdMicros, 0);
        await withWorkspace(this.db, workspaceId, async (tx) => {
          await tx.insert(llmUsage).values(rows);
          if (totalCost > 0) {
            await tx
              .insert(usageCounters)
              .values({ workspaceId, day: dhakaDate(), metric: "llm_cost_usd_micros", value: totalCost })
              .onConflictDoUpdate({
                target: [usageCounters.workspaceId, usageCounters.day, usageCounters.metric],
                set: { value: sql`${usageCounters.value} + excluded.value`, updatedAt: sql`now()` },
              });
          }
        });
      } catch (err) {
        // Metering must never break a customer reply; usage.rollup reconciles from what was written.
        this.log?.error({ err: (err as Error).message, workspaceId, count: recs.length }, "failed to write llm_usage");
      }
    }
  }
}

/** Buffers usage for one agent turn; `flush` writes everything (marking the final reply call). */
export class BufferedUsageSink implements UsageSink {
  readonly records: UsageRecord[] = [];
  constructor(private readonly writer: UsageWriter) {}
  record(rec: UsageRecord): void {
    this.records.push(rec);
  }
  async flush(markReplyIndex: number | null = null): Promise<void> {
    const recs = this.records.map((r, i) => (i === markReplyIndex ? { ...r, isReply: true } : r));
    this.records.length = 0;
    await this.writer.writeMany(recs);
  }
}
