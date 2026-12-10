"use client";

import { dhakaDate } from "@ecom/shared/format";
import { BarChart3, Inbox, Send, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { Alert } from "@/components/ui/alert";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { useFormat } from "@/hooks/use-format";
import { useApiQuery } from "@/lib/query";

type Range = "7" | "30" | "90";

function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d) + days * 86_400_000).toISOString().slice(0, 10);
}

/** ISO date → a Date at noon UTC (same calendar day in Asia/Dhaka) for display formatting. */
const dayToDate = (iso: string) => new Date(`${iso}T06:00:00Z`);

const COLORS = {
  ai: "var(--brand-accent)",
  inbound: "var(--brand-primary)",
};

export function UsagePanel() {
  const t = useTranslations("settings.usage");
  const fmt = useFormat();
  const [range, setRange] = React.useState<Range>("30");

  const to = dhakaDate();
  const from = addDays(to, -(Number(range) - 1));
  const usage = useApiQuery("usageSummary", { query: { from, to } }, { staleTime: 60_000 });

  const daily = usage.data?.daily ?? [];
  const totals = usage.data?.totals ?? { aiReplies: 0, messagesIn: 0, messagesOut: 0 };
  const today = daily.at(-1);
  const days = Math.max(1, daily.length);
  const aiShare = totals.messagesIn > 0 ? Math.min(100, (totals.aiReplies / totals.messagesIn) * 100) : null;
  const empty = usage.isSuccess && totals.aiReplies + totals.messagesIn + totals.messagesOut === 0;

  const chartData = React.useMemo(
    () => daily.map((d) => ({ date: d.date, label: fmt.date(dayToDate(d.date), { withYear: false }), ai: d.aiReplies, inbound: d.messagesIn })),
    [daily, fmt],
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-fg">{t("heading")}</h2>
          <p className="text-sm text-fg-secondary">{t("description")}</p>
        </div>
        <SegmentedControl
          label={t("heading")}
          size="sm"
          value={range}
          onValueChange={setRange}
          options={(["7", "30", "90"] as const).map((v) => ({ value: v, label: t(`range.${v}`) }))}
        />
      </div>

      <Alert tone="ai">{t("pilotNote")}</Alert>

      {usage.isError ? (
        <ErrorState error={usage.error} onRetry={() => void usage.refetch()} retrying={usage.isFetching} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatTile
              label={t("aiReplies")}
              value={fmt.number(totals.aiReplies)}
              icon={<Sparkles />}
              accent="ai"
              loading={usage.isPending}
              sparkline={daily.map((d) => d.aiReplies)}
              comparison={today ? t("today", { value: fmt.number(today.aiReplies) }) : undefined}
            />
            <StatTile
              label={t("messagesIn")}
              value={fmt.number(totals.messagesIn)}
              icon={<Inbox />}
              accent="brand"
              loading={usage.isPending}
              sparkline={daily.map((d) => d.messagesIn)}
              comparison={t("perDay", { value: fmt.number(Math.round(totals.messagesIn / days)) })}
            />
            <StatTile
              label={t("messagesOut")}
              value={fmt.number(totals.messagesOut)}
              icon={<Send />}
              accent="info"
              loading={usage.isPending}
              sparkline={daily.map((d) => d.messagesOut)}
              comparison={t("perDay", { value: fmt.number(Math.round(totals.messagesOut / days)) })}
            />
          </div>

          <Card>
            <CardHeader
              icon={<BarChart3 />}
              title={t("chartTitle")}
              description={aiShare !== null ? t("aiShare", { value: fmt.percent(aiShare) }) : undefined}
              actions={
                <div className="flex items-center gap-4 text-xs text-fg-secondary">
                  <span className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-sm" style={{ background: COLORS.ai }} aria-hidden />
                    {t("aiReplies")}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-sm" style={{ background: COLORS.inbound }} aria-hidden />
                    {t("messagesIn")}
                  </span>
                </div>
              }
            />
            <div className="border-t border-line px-2 pt-4 pb-2 sm:px-4">
              {usage.isPending ? (
                <Skeleton className="h-72 w-full" shape="block" />
              ) : empty ? (
                <EmptyState size="sm" tone="neutral" icon={<BarChart3 />} title={t("emptyTitle")} description={t("emptyDescription")} />
              ) : (
                <div className="h-72 w-full" role="img" aria-label={t("chartTitle")}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} barGap={2} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                      <CartesianGrid vertical={false} stroke="var(--border-subtle)" />
                      <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 11, fill: "var(--text-tertiary, #94a3b8)" }}
                        interval="preserveStartEnd"
                        minTickGap={16}
                      />
                      <YAxis
                        allowDecimals={false}
                        tickLine={false}
                        axisLine={false}
                        width={44}
                        tick={{ fontSize: 11, fill: "var(--text-tertiary, #94a3b8)" }}
                        tickFormatter={(v: number) => fmt.compact(v)}
                      />
                      <ChartTooltip
                        cursor={{ fill: "var(--border-subtle)", opacity: 0.6 }}
                        content={({ active, payload }) => {
                          const p = payload?.[0]?.payload as { date: string; ai: number; inbound: number } | undefined;
                          if (!active || !p) return null;
                          return (
                            <div className="rounded-lg border border-line bg-surface-raised px-3 py-2 text-xs shadow-md">
                              <div className="mb-1 font-semibold text-fg">{fmt.weekday(dayToDate(p.date))}, {fmt.date(dayToDate(p.date))}</div>
                              <div className="flex items-center gap-2 text-fg-secondary">
                                <span className="size-2 rounded-sm" style={{ background: COLORS.ai }} />
                                {t("aiReplies")}: <span className="tabular font-medium text-fg">{fmt.number(p.ai)}</span>
                              </div>
                              <div className="flex items-center gap-2 text-fg-secondary">
                                <span className="size-2 rounded-sm" style={{ background: COLORS.inbound }} />
                                {t("messagesIn")}: <span className="tabular font-medium text-fg">{fmt.number(p.inbound)}</span>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="inbound" fill={COLORS.inbound} radius={[3, 3, 0, 0]} maxBarSize={18} fillOpacity={0.35} />
                      <Bar dataKey="ai" fill={COLORS.ai} radius={[3, 3, 0, 0]} maxBarSize={18} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
