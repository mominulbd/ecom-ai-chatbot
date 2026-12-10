"use client";

import { Bot, Coins, Cpu, DollarSign, Sparkles } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApiQuery } from "@/lib/query";
import { addDays, bdt, dhakaToday, num, usd } from "./admin-format";
import { TableSkeletonRows } from "./admin-ui";
import { CostBreakdownChart, CostTrendChart } from "./ai-cost-charts";

type Range = "7" | "30" | "90";

/** Platform AI cost: daily trend, top tenants, model mix (llm_usage aggregates, USD + BDT). */
export function AiCostReport() {
  const [range, setRange] = React.useState<Range>("30");
  const to = dhakaToday();
  const from = addDays(to, -(Number(range) - 1));
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(Number(range) - 1));

  const daily = useApiQuery("adminAiCost", { query: { groupBy: "day", from, to } }, { placeholderData: (p) => p });
  const tenants = useApiQuery("adminAiCost", { query: { groupBy: "workspace", from, to } }, { placeholderData: (p) => p });
  const models = useApiQuery("adminAiCost", { query: { groupBy: "model", from, to } }, { placeholderData: (p) => p });
  const prev = useApiQuery("adminAiCost", { query: { groupBy: "model", from: prevFrom, to: prevTo } }, { placeholderData: (p) => p });

  const error = daily.error ?? tenants.error ?? models.error;
  if (error) {
    return (
      <Card>
        <ErrorState error={error} onRetry={() => void Promise.all([daily.refetch(), tenants.refetch(), models.refetch()])} />
      </Card>
    );
  }

  const t = daily.data?.totals;
  const p = prev.data?.totals;
  const delta = t && p && p.costUsd > 0 ? Math.round(((t.costUsd - p.costUsd) / p.costUsd) * 1000) / 10 : null;
  const perReply = t && t.aiReplies > 0 ? t.costUsd / t.aiReplies : null;
  const activeTenants = tenants.data?.rows.filter((r) => r.calls > 0).length ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<Range>
          label="Range"
          value={range}
          onValueChange={setRange}
          options={[
            { value: "7", label: "7 days" },
            { value: "30", label: "30 days" },
            { value: "90", label: "90 days" },
          ]}
        />
        <span className="text-xs text-fg-tertiary">
          {from} → {to} · Asia/Dhaka days{daily.data ? ` · 1 USD = ৳${daily.data.usdToBdtRate}` : ""}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="AI cost"
          value={t ? usd(t.costUsd) : ""}
          icon={<DollarSign />}
          accent="ai"
          loading={!t}
          delta={delta !== null ? `${delta > 0 ? "+" : ""}${delta}%` : undefined}
          trend={delta === null ? undefined : delta > 0 ? "up" : delta < 0 ? "down" : "neutral"}
          lowerIsBetter
          comparison={delta !== null ? "vs previous period" : undefined}
          footer={t ? `${bdt(t.costBdtMinor)} in BDT` : undefined}
        />
        <StatTile label="AI replies" value={t ? num(t.aiReplies) : ""} icon={<Bot />} accent="ai" loading={!t} footer={t ? `${num(t.calls)} model calls` : undefined} />
        <StatTile label="Cost per AI reply" value={perReply !== null ? usd(perReply) : t ? "—" : ""} icon={<Coins />} loading={!t} footer={perReply !== null ? `≈ ${bdt(Math.round(perReply * (daily.data?.usdToBdtRate ?? 0) * 100))} per reply` : undefined} />
        <StatTile
          label="Tokens"
          value={t ? `${num(Math.round((t.inputTokens + t.outputTokens) / 1000))}k` : ""}
          icon={<Cpu />}
          loading={!t}
          footer={t ? `${num(Math.round(t.inputTokens / 1000))}k in · ${num(Math.round(t.outputTokens / 1000))}k out · ${num(Math.round(t.cachedInputTokens / 1000))}k cached` : undefined}
        />
      </div>

      <Card>
        <CardHeader icon={<Sparkles />} title="Daily cost & AI replies" description="Cost (violet area, USD) against AI replies (indigo line)." />
        <CardContent>{daily.data ? <CostTrendChart rows={daily.data.rows} height={300} /> : <Skeleton shape="block" className="h-[300px] w-full" />}</CardContent>
      </Card>

      <div className="grid gap-5 xl:grid-cols-5">
        <Card className="overflow-hidden p-0 xl:col-span-3">
          <div className="px-5 pt-5 pb-3">
            <h3 className="text-sm font-semibold">Top tenants by cost</h3>
            <p className="text-13 text-fg-secondary">{num(activeTenants)} tenants used AI in this period</p>
          </div>
          {tenants.data && tenants.data.rows.length === 0 ? (
            <EmptyState size="sm" tone="ai" icon={<Bot />} title="No AI usage in this period" />
          ) : (
            <TableContainer className="max-h-[420px] overflow-y-auto">
              <Table className="text-13">
                <TableHeader>
                  <TableRow>
                    <TableHead>Tenant</TableHead>
                    <TableHead align="end">AI replies</TableHead>
                    <TableHead align="end">Calls</TableHead>
                    <TableHead align="end">Cost / reply</TableHead>
                    <TableHead align="end">Cost (USD)</TableHead>
                    <TableHead align="end">Cost (BDT)</TableHead>
                    <TableHead className="w-28">Share</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {!tenants.data ? (
                    <TableSkeletonRows rows={6} cols={7} />
                  ) : (
                    tenants.data.rows.map((r) => {
                      const share = tenants.data.totals.costUsd > 0 ? (r.costUsd / tenants.data.totals.costUsd) * 100 : 0;
                      return (
                        <TableRow key={r.key}>
                          <TableCell className="max-w-56">
                            <Link href={`/admin/tenants/${r.key}`} className="truncate font-medium hover:underline">
                              {r.label}
                            </Link>
                          </TableCell>
                          <TableCell align="end">{num(r.aiReplies)}</TableCell>
                          <TableCell align="end">{num(r.calls)}</TableCell>
                          <TableCell align="end">{r.aiReplies > 0 ? usd(r.costUsd / r.aiReplies) : "—"}</TableCell>
                          <TableCell align="end" className="font-medium">
                            {usd(r.costUsd)}
                          </TableCell>
                          <TableCell align="end" className="text-fg-secondary">
                            {bdt(r.costBdtMinor)}
                          </TableCell>
                          <TableCell>
                            <span className="flex items-center gap-2">
                              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                                <span className="block h-full rounded-full bg-ai" style={{ width: `${Math.max(2, share)}%` }} />
                              </span>
                              <span className="w-9 text-end text-11 tabular text-fg-tertiary">{share.toFixed(0)}%</span>
                            </span>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Model mix" description="Cost by provider:model" />
          <CardContent>
            <Tabs defaultValue="chart" variant="contained">
              <TabsList>
                <TabsTrigger value="chart">Chart</TabsTrigger>
                <TabsTrigger value="table">Tokens</TabsTrigger>
              </TabsList>
              <TabsContent value="chart" className="pt-4">
                {!models.data ? (
                  <Skeleton shape="block" className="h-48 w-full" />
                ) : models.data.rows.length === 0 ? (
                  <EmptyState size="sm" tone="ai" icon={<Cpu />} title="No model calls" />
                ) : (
                  <CostBreakdownChart rows={models.data.rows} />
                )}
              </TabsContent>
              <TabsContent value="table" className="pt-3">
                <div className="flex flex-col divide-y divide-line-subtle text-13">
                  {(models.data?.rows ?? []).map((r) => (
                    <div key={r.key} className="flex flex-col gap-0.5 py-2">
                      <span className="flex items-center justify-between gap-3">
                        <span className="truncate font-mono text-xs font-medium">{r.label}</span>
                        <span className="tabular font-medium">{usd(r.costUsd)}</span>
                      </span>
                      <span className="text-11 text-fg-tertiary tabular">
                        {num(r.calls)} calls · {num(Math.round(r.inputTokens / 1000))}k in · {num(Math.round(r.outputTokens / 1000))}k out ·{" "}
                        {num(Math.round(r.cachedInputTokens / 1000))}k cached
                      </span>
                    </div>
                  ))}
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
