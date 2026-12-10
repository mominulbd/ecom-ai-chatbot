/**
 * usage.rollup: reconcile usage_counters for one Asia/Dhaka day from the source tables (llm_usage, messages).
 * Live increments keep the counters fresh; this job makes them exact. Cross-tenant by design (CONVENTIONS §4.5),
 * so it runs under withSystem; an optional workspaceId narrows it to one tenant.
 */
import type { Job } from "bullmq";
import { UsageRollupJob } from "@ecom/contracts";
import { sql, withSystem } from "@ecom/db";
import { dhakaDate } from "@ecom/shared";
import type { WorkerContext } from "../context.js";
import { USAGE_METRICS } from "../domain/usage.js";

export function createUsageRollupProcessor(ctx: WorkerContext) {
  return async function processUsageRollup(job: Job): Promise<{ day: string; rows: number }> {
    const data = UsageRollupJob.parse(job.data);
    const day = data.date ?? dhakaDate();
    const wsFilter = (col: string) => (data.workspaceId ? sql`and ${sql.raw(col)} = ${data.workspaceId}::uuid` : sql``);
    // [start, end) of the Dhaka business day, in UTC.
    const start = sql`((${day}::date)::timestamp at time zone 'Asia/Dhaka')`;
    const end = sql`(((${day}::date) + 1)::timestamp at time zone 'Asia/Dhaka')`;

    const rows = await withSystem(ctx.db, async (tx) => {
      let total = 0;
      const upsert = async (metric: string, select: ReturnType<typeof sql>) => {
        const res = await tx.execute(sql`
          insert into usage_counters (workspace_id, day, metric, value, updated_at)
          select workspace_id, ${day}::date, ${metric}, value, now() from (${select}) s
          on conflict (workspace_id, day, metric) do update set value = excluded.value, updated_at = now()
        `);
        total += Number((res as unknown as { count?: number }).count ?? 0);
      };

      await upsert(
        USAGE_METRICS.aiReplies,
        sql`select workspace_id, count(*)::bigint as value from llm_usage
            where is_reply and success and created_at >= ${start} and created_at < ${end} ${wsFilter("workspace_id")}
            group by workspace_id`,
      );
      await upsert(
        USAGE_METRICS.llmCost,
        sql`select workspace_id, coalesce(sum(cost_usd_micros), 0)::bigint as value from llm_usage
            where created_at >= ${start} and created_at < ${end} ${wsFilter("workspace_id")}
            group by workspace_id`,
      );
      await upsert(
        USAGE_METRICS.messagesIn,
        sql`select workspace_id, count(*)::bigint as value from messages
            where direction = 'inbound' and sent_at >= ${start} and sent_at < ${end} ${wsFilter("workspace_id")}
            group by workspace_id`,
      );
      await upsert(
        USAGE_METRICS.messagesOut,
        sql`select workspace_id, count(*)::bigint as value from messages
            where direction = 'outbound' and sender_type <> 'system' and delivery_status in ('sent', 'delivered', 'read')
              and sent_at >= ${start} and sent_at < ${end} ${wsFilter("workspace_id")}
            group by workspace_id`,
      );
      return total;
    });

    ctx.log.info({ day, workspaceId: data.workspaceId ?? null, rows }, "usage rollup done");
    return { day, rows };
  };
}
