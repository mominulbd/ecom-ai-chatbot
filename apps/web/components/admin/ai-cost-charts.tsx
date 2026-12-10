"use client";

import type { AiCostRow } from "@ecom/contracts";
import * as React from "react";
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { compact, day, num, usd } from "./admin-format";

const AXIS = { fontSize: 11, fill: "var(--color-fg-tertiary)" } as const;

function ChartTooltip({
  active,
  payload,
  label,
  labelFormat,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string; dataKey?: string | number }[];
  label?: string | number;
  labelFormat?: (l: string) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-40 rounded-lg border border-line bg-surface-raised px-3 py-2 text-xs shadow-lg">
      <p className="mb-1.5 font-medium text-fg">{labelFormat ? labelFormat(String(label)) : label}</p>
      <div className="flex flex-col gap-1">
        {payload.map((p) => (
          <div key={String(p.dataKey)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-fg-secondary">
              <span className="size-2 rounded-full" style={{ background: p.color }} />
              {p.name}
            </span>
            <span className="tabular font-medium text-fg">{p.dataKey === "costUsd" ? usd(Number(p.value ?? 0)) : num(Number(p.value ?? 0))}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Daily AI cost (area, USD) with AI replies (line) on a second axis. Rows must be groupBy=day. */
export function CostTrendChart({ rows, height = 280 }: { rows: AiCostRow[]; height?: number }) {
  const data = rows.map((r) => ({ date: r.key, costUsd: r.costUsd, aiReplies: r.aiReplies }));
  const gradientId = React.useId().replace(/:/g, "");
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`cost-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-ai)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--color-ai)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line-subtle)" vertical={false} />
          <XAxis dataKey="date" tickFormatter={day} tick={AXIS} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis
            yAxisId="cost"
            tickFormatter={(v: number) => (v >= 1 ? `$${compact(v)}` : `$${v.toFixed(2)}`)}
            tick={AXIS}
            axisLine={false}
            tickLine={false}
            width={52}
          />
          <YAxis yAxisId="replies" orientation="right" tickFormatter={(v: number) => compact(v)} tick={AXIS} axisLine={false} tickLine={false} width={40} />
          <Tooltip content={<ChartTooltip labelFormat={day} />} cursor={{ stroke: "var(--color-line)" }} />
          <Area
            yAxisId="cost"
            type="monotone"
            dataKey="costUsd"
            name="Cost"
            stroke="var(--color-ai)"
            strokeWidth={2}
            fill={`url(#cost-${gradientId})`}
            activeDot={{ r: 4 }}
          />
          <Line yAxisId="replies" type="monotone" dataKey="aiReplies" name="AI replies" stroke="var(--color-brand)" strokeWidth={1.5} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Horizontal bars: cost per group (model or tenant), top N. */
export function CostBreakdownChart({ rows, height, top = 8 }: { rows: AiCostRow[]; height?: number; top?: number }) {
  const data = rows.slice(0, top).map((r) => ({ label: r.label, costUsd: r.costUsd }));
  const h = height ?? Math.max(120, data.length * 34 + 16);
  return (
    <div style={{ height: h }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barCategoryGap={8}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-line-subtle)" horizontal={false} />
          <XAxis type="number" tickFormatter={(v: number) => (v >= 1 ? `$${compact(v)}` : `$${v.toFixed(2)}`)} tick={AXIS} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="label" tick={{ ...AXIS, fill: "var(--color-fg-secondary)" }} axisLine={false} tickLine={false} width={150} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--color-hover)" }} />
          <Bar dataKey="costUsd" name="Cost" fill="var(--color-ai)" radius={[0, 4, 4, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
