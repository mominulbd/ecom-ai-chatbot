"use client";

import type { HomeKpis, KpiValue } from "@ecom/contracts";
import { Bot, Hourglass, MessagesSquare, ShoppingBag } from "lucide-react";
import { useTranslations } from "next-intl";
import { StatTile } from "@/components/ui/stat-tile";
import type { Formatter } from "@/hooks/use-format";

function delta(kpi: KpiValue, fmt: Formatter): { delta?: string; trend: "up" | "down" | "neutral" } {
  if (kpi.changePct === null) return { trend: "neutral" };
  const rounded = Math.round(kpi.changePct * 10) / 10;
  if (rounded === 0) return { delta: fmt.percent(0), trend: "neutral" };
  return { delta: `${rounded > 0 ? "+" : "−"}${fmt.percent(Math.abs(rounded))}`, trend: rounded > 0 ? "up" : "down" };
}

export function KpiTiles({ data, loading, fmt }: { data: HomeKpis | undefined; loading: boolean; fmt: Formatter }) {
  const t = useTranslations("home.kpi");

  if (!data || loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label={t("conversations")} value="" icon={<MessagesSquare />} loading />
        <StatTile label={t("aiHandled")} value="" icon={<Bot />} accent="ai" loading />
        <StatTile label={t("waiting")} value="" icon={<Hourglass />} accent="warning" loading />
        <StatTile label={t("orders")} value="" icon={<ShoppingBag />} accent="success" loading />
      </div>
    );
  }

  const conv = delta(data.conversations, fmt);
  const ai = delta(data.aiHandledPct, fmt);
  const orders = delta(data.orders, fmt);
  const waitingSince = data.waitingOnHuman.oldestWaitingSince;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile
        label={t("conversations")}
        value={fmt.number(data.conversations.value, 0)}
        icon={<MessagesSquare />}
        delta={conv.delta}
        trend={conv.trend}
        comparison={conv.delta ? t("vsPrevious") : t("noBaseline")}
        sparkline={data.conversations.series.map((p) => p.value)}
        href="/inbox"
      />
      <StatTile
        label={t("aiHandled")}
        value={fmt.percent(data.aiHandledPct.value)}
        icon={<Bot />}
        accent="ai"
        delta={ai.delta}
        trend={ai.trend}
        comparison={ai.delta ? t("vsPrevious") : t("noBaseline")}
        sparkline={data.aiHandledPct.series.map((p) => p.value)}
        footer={t("aiRepliesToday", { count: fmt.number(data.aiRepliesToday, 0) })}
      />
      <StatTile
        label={t("waiting")}
        value={fmt.number(data.waitingOnHuman.value, 0)}
        icon={<Hourglass />}
        accent="warning"
        lowerIsBetter
        footer={
          waitingSince
            ? t("oldestWaiting", { time: fmt.duration(Date.now() - new Date(waitingSince).getTime()) })
            : t("noneWaiting")
        }
        href="/inbox?filter=waiting"
      />
      <StatTile
        label={t("orders")}
        value={fmt.number(data.orders.value, 0)}
        icon={<ShoppingBag />}
        accent="success"
        delta={orders.delta}
        trend={orders.trend}
        comparison={t("ordersValue", { amount: fmt.bdt(data.orders.valueMinor) })}
        sparkline={data.orders.series.map((p) => p.value)}
        href="/orders"
      />
    </div>
  );
}
