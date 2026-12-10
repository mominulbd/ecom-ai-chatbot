"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { useFormat } from "@/hooks/use-format";
import type { StockLevel } from "./commerce-utils";

/** Stock pill: semantic colors only (green = in stock, amber = low, red = out). */
export function StockBadge({ level, quantity, tracked = true, size = "sm" }: { level: StockLevel; quantity?: number; tracked?: boolean; size?: "sm" | "md" }) {
  const t = useTranslations("catalog.stock");
  const fmt = useFormat();
  if (!tracked) {
    return (
      <Badge tone="neutral" size={size}>
        {t("untracked")}
      </Badge>
    );
  }
  if (level === "out")
    return (
      <Badge tone="danger" size={size} dot>
        {t("out")}
      </Badge>
    );
  const label = quantity !== undefined ? t(level === "low" ? "lowCount" : "inCount", { count: fmt.number(quantity) }) : t(level === "low" ? "low" : "in");
  return (
    <Badge tone={level === "low" ? "warning" : "success"} size={size} dot>
      {label}
    </Badge>
  );
}
