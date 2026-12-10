import { Inject, Injectable } from "@nestjs/common";
import type { AiCostQuery, AiCostReport, AiCostRow } from "@ecom/contracts";
import { sql } from "@ecom/db";
import { AppError, dhakaDate, type ApiEnv } from "@ecom/shared";
import { API_ENV } from "../../config/config.module.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { addDays, dateRange, dhakaDayStart, microsToUsd, toInt, usdToBdtMinor } from "./admin.util.js";

const DEFAULT_DAYS = 30;
const MAX_DAYS = 366;

type Agg = Omit<AiCostRow, "key" | "label">;

/** AI cost per tenant / model / day from llm_usage (micro-USD), converted to BDT at USD_TO_BDT_RATE. */
@Injectable()
export class AdminAiCostService {
  constructor(
    private readonly tenant: TenantContext,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async report(q: AiCostQuery): Promise<AiCostReport> {
    const to = q.to ?? dhakaDate();
    const from = q.from ?? addDays(to, -(DEFAULT_DAYS - 1));
    if (from > to) throw AppError.validation({ from: ["from must be on or before to"] });
    if (dateRange(from, to).length > MAX_DAYS) throw AppError.validation({ from: [`Range is limited to ${MAX_DAYS} days`] });

    const start = dhakaDayStart(from);
    const end = dhakaDayStart(addDays(to, 1));
    const wsFilter = q.workspaceId ? sql`and l.workspace_id = ${q.workspaceId}` : sql``;
    const keyExpr =
      q.groupBy === "workspace"
        ? sql`l.workspace_id::text`
        : q.groupBy === "model"
          ? sql`(l.provider || ':' || l.model)`
          : sql`to_char((l.created_at at time zone 'Asia/Dhaka')::date, 'YYYY-MM-DD')`;
    const labelExpr = q.groupBy === "workspace" ? sql`max(w.name)` : sql`min(${keyExpr})`;

    const rows = await this.tenant.system((tx) =>
      tx.execute<Record<string, unknown>>(sql`
        select
          ${keyExpr} as key,
          ${labelExpr} as label,
          count(*) filter (where l.is_reply)::int as ai_replies,
          count(*)::int as calls,
          coalesce(sum(l.input_tokens), 0)::bigint as input_tokens,
          coalesce(sum(l.output_tokens), 0)::bigint as output_tokens,
          coalesce(sum(l.cached_input_tokens), 0)::bigint as cached_input_tokens,
          coalesce(sum(l.cost_usd_micros), 0)::bigint as cost_micros
        from llm_usage l
        join workspaces w on w.id = l.workspace_id
        where l.created_at >= ${start} and l.created_at < ${end} ${wsFilter}
        group by 1`),
    );

    const rate = this.env.USD_TO_BDT_RATE;
    const toAgg = (r: Record<string, unknown>): Agg => {
      const costUsd = microsToUsd(r.cost_micros);
      return {
        aiReplies: toInt(r.ai_replies),
        calls: toInt(r.calls),
        inputTokens: toInt(r.input_tokens),
        outputTokens: toInt(r.output_tokens),
        cachedInputTokens: toInt(r.cached_input_tokens),
        costUsd,
        costBdtMinor: usdToBdtMinor(costUsd, rate),
      };
    };

    let out: AiCostRow[] = rows.map((r) => ({ key: String(r.key), label: String(r.label ?? r.key), ...toAgg(r) }));
    if (q.groupBy === "day") {
      // Dense daily series (zero days included) for charts.
      const byDay = new Map(out.map((r) => [r.key, r]));
      out = dateRange(from, to).map(
        (d) =>
          byDay.get(d) ?? { key: d, label: d, aiReplies: 0, calls: 0, inputTokens: 0, outputTokens: 0, cachedInputTokens: 0, costUsd: 0, costBdtMinor: 0 },
      );
    } else {
      out.sort((a, b) => b.costUsd - a.costUsd || b.calls - a.calls);
    }

    const totalMicros = rows.reduce((s, r) => s + toInt(r.cost_micros), 0);
    const totalUsd = totalMicros / 1_000_000;
    const totals: Agg = {
      aiReplies: out.reduce((s, r) => s + r.aiReplies, 0),
      calls: out.reduce((s, r) => s + r.calls, 0),
      inputTokens: out.reduce((s, r) => s + r.inputTokens, 0),
      outputTokens: out.reduce((s, r) => s + r.outputTokens, 0),
      cachedInputTokens: out.reduce((s, r) => s + r.cachedInputTokens, 0),
      costUsd: totalUsd,
      costBdtMinor: usdToBdtMinor(totalUsd, rate),
    };
    return { from, to, groupBy: q.groupBy, usdToBdtRate: rate, rows: out, totals };
  }
}
