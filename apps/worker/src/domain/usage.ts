import { sql, usageCounters, type Tx } from "@ecom/db";
import { dhakaDate } from "@ecom/shared";

/** usage_counters metrics (Asia/Dhaka business day). */
export const USAGE_METRICS = {
  aiReplies: "ai_replies",
  messagesIn: "messages_in",
  messagesOut: "messages_out",
  llmCost: "llm_cost_usd_micros",
} as const;
export type UsageMetric = (typeof USAGE_METRICS)[keyof typeof USAGE_METRICS];

/** Live counter increment inside the tenant transaction (usage.rollup reconciles later). */
export async function incrementUsage(tx: Tx, workspaceId: string, metric: UsageMetric, by = 1, at: Date = new Date()): Promise<void> {
  if (by === 0) return;
  await tx
    .insert(usageCounters)
    .values({ workspaceId, day: dhakaDate(at), metric, value: by, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: [usageCounters.workspaceId, usageCounters.day, usageCounters.metric],
      set: { value: sql`${usageCounters.value} + excluded.value`, updatedAt: sql`now()` },
    });
}
