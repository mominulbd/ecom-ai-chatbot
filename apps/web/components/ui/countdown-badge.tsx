"use client";

import { Clock, Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { useFormat } from "@/hooks/use-format";
import { cn } from "@/lib/utils";
import { Tooltip } from "./tooltip";

export interface CountdownBadgeProps {
  /** When the messaging window closes (ISO string or Date). Null → closed / unknown. */
  expiresAt: string | Date | null | undefined;
  /** Threshold under which the badge turns amber (default 1 hour). */
  warnBelowMs?: number;
  size?: "sm" | "md";
  /** Show the explanatory tooltip (24-hour Meta messaging window). */
  withTooltip?: boolean;
  className?: string;
  onExpire?: () => void;
}

/**
 * 24-hour customer-service window countdown (Messenger / Instagram / WhatsApp).
 * > 1h left: neutral · < 1h: warning (ticks every second under 10 min) · closed: danger with lock.
 */
export function CountdownBadge({ expiresAt, warnBelowMs = 3_600_000, size = "md", withTooltip = true, className, onExpire }: CountdownBadgeProps) {
  const t = useTranslations("common.countdown");
  const fmt = useFormat();
  const target = expiresAt ? new Date(expiresAt).getTime() : null;
  const [now, setNow] = React.useState(() => Date.now());
  const remaining = target === null ? 0 : target - now;
  const closed = remaining <= 0;
  const firedRef = React.useRef(false);

  React.useEffect(() => {
    if (target === null) return;
    const left = target - Date.now();
    if (left <= 0) return;
    const interval = left < 600_000 ? 1000 : 30_000;
    const id = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(id);
  }, [target, closed, remaining < 600_000]);

  React.useEffect(() => {
    if (closed && target !== null && !firedRef.current) {
      firedRef.current = true;
      onExpire?.();
    }
    if (!closed) firedRef.current = false;
  }, [closed, target, onExpire]);

  const warn = !closed && remaining < warnBelowMs;
  const label = closed ? t("closed") : t("remaining", { time: fmt.duration(remaining, { withSeconds: remaining < 600_000 }) });

  const badge = (
    <span
      role="timer"
      aria-live={warn ? "polite" : "off"}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-medium tabular",
        size === "sm" ? "h-5 px-2 text-11 [&_svg]:size-3" : "h-6 px-2.5 text-xs [&_svg]:size-3.5",
        closed && "border-transparent bg-danger-subtle text-danger-text",
        warn && "border-transparent bg-warning-subtle text-warning-text",
        !closed && !warn && "border-line bg-muted text-fg-secondary",
        className,
      )}
    >
      {closed ? <Lock /> : <Clock className={cn(warn && "animate-pulse-soft")} />}
      {label}
    </span>
  );
  if (!withTooltip) return badge;
  return <Tooltip content={closed ? t("closedHint") : t("openHint")}>{badge}</Tooltip>;
}
