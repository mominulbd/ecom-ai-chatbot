import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Skeleton } from "./skeleton";

export interface StatTileProps {
  label: React.ReactNode;
  /** Already formatted value (digits follow the locale). */
  value: React.ReactNode;
  /** Already formatted delta, e.g. "+১২%". */
  delta?: React.ReactNode;
  trend?: "up" | "down" | "neutral";
  /** Flip colours: a decrease is good (e.g. "waiting on human"). */
  lowerIsBetter?: boolean;
  comparison?: React.ReactNode;
  icon?: React.ReactNode;
  /** Accent for the icon tile. AI metrics use "ai" (violet). */
  accent?: "brand" | "ai" | "success" | "warning" | "danger" | "info";
  /** Small inline sparkline (0..n values). */
  sparkline?: number[];
  footer?: React.ReactNode;
  href?: string;
  loading?: boolean;
  className?: string;
}

const accents = {
  brand: "bg-brand-subtle text-brand-text",
  ai: "bg-ai-subtle text-ai-text",
  success: "bg-success-subtle text-success-text",
  warning: "bg-warning-subtle text-warning-text",
  danger: "bg-danger-subtle text-danger-text",
  info: "bg-info-subtle text-info-text",
} as const;

const sparkStroke = {
  brand: "var(--brand-primary)",
  ai: "var(--brand-accent)",
  success: "var(--status-success)",
  warning: "var(--status-warning)",
  danger: "var(--status-danger)",
  info: "var(--status-info)",
} as const;

function Sparkline({ data, color }: { data: number[]; color: string }) {
  const id = React.useId();
  if (data.length < 2) return null;
  const w = 120;
  const h = 36;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 3 - ((v - min) / span) * (h - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${w},${h} L0,${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-9 w-28" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={`g${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#g${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** KPI stat card (design-system "KPI Stat Card"). */
export function StatTile({
  label,
  value,
  delta,
  trend = "neutral",
  lowerIsBetter,
  comparison,
  icon,
  accent = "brand",
  sparkline,
  footer,
  href,
  loading,
  className,
}: StatTileProps) {
  const good = trend === "neutral" ? null : (trend === "up") !== Boolean(lowerIsBetter);
  const TrendIcon = trend === "up" ? ArrowUpRight : trend === "down" ? ArrowDownRight : Minus;

  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="text-13 font-medium text-fg-secondary">{label}</span>
        {icon ? <span className={cn("flex size-9 items-center justify-center rounded-lg [&_svg]:size-[18px]", accents[accent])}>{icon}</span> : null}
      </div>
      {loading ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-3 w-32" />
        </div>
      ) : (
        <div className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-3xl font-semibold tracking-tight text-fg tabular">{value}</span>
            {delta || comparison ? (
              <span className="flex flex-wrap items-center gap-1.5 text-xs">
                {delta ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold tabular",
                      good === null && "bg-muted text-fg-secondary",
                      good === true && "bg-success-subtle text-success-text",
                      good === false && "bg-danger-subtle text-danger-text",
                    )}
                  >
                    <TrendIcon className="size-3" />
                    {delta}
                  </span>
                ) : null}
                {comparison ? <span className="text-fg-tertiary">{comparison}</span> : null}
              </span>
            ) : null}
          </div>
          {sparkline ? <Sparkline data={sparkline} color={sparkStroke[accent]} /> : null}
        </div>
      )}
      {footer ? <div className="border-t border-line pt-3 text-xs text-fg-tertiary">{footer}</div> : null}
    </>
  );

  const classes = cn(
    "flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-xs",
    href && "transition-[box-shadow,border-color] hover:border-line-hover hover:shadow-md focus-visible:shadow-focus focus-visible:outline-none",
    className,
  );
  return href ? (
    <Link href={href} className={classes}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}
