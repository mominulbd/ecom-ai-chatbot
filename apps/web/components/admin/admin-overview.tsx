"use client";

import { AlertTriangle, Bot, Building2, DollarSign, MessageCircle, RadioTower, Webhook } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { StatTile } from "@/components/ui/stat-tile";
import { useApiQuery } from "@/lib/query";

const n = (v: number) => v.toLocaleString("en-US");
const usd = (v: number) => v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

/** Platform overview tiles from GET /admin/overview (English, Latin digits). */
export function AdminOverview() {
  const q = useApiQuery("adminOverview", undefined, { refetchInterval: 60_000 });

  if (q.isError) {
    return (
      <Card>
        <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />
      </Card>
    );
  }

  const d = q.data;
  const loading = q.isPending;
  const wa = d?.whatsappSignups7d;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile
        label="Tenants"
        value={d ? n(d.tenants.total) : ""}
        icon={<Building2 />}
        loading={loading}
        footer={d ? `${n(d.tenants.active7d)} active (7d) · ${n(d.tenants.newToday)} new today · ${n(d.tenants.suspended)} suspended` : undefined}
        href="/admin/tenants"
      />
      <StatTile
        label="Channels at risk / broken"
        value={d ? `${n(d.channels.atRisk)} / ${n(d.channels.broken)}` : ""}
        icon={d && d.channels.broken > 0 ? <AlertTriangle /> : <RadioTower />}
        accent={d && d.channels.broken > 0 ? "danger" : "warning"}
        loading={loading}
        footer={d ? `${n(d.channels.total)} connected · ${n(d.channels.disconnects24h)} disconnects (24h)` : undefined}
        href="/admin/channels"
      />
      <StatTile
        label="Webhook failures (24h)"
        value={d ? n(d.webhooks.failed24h) : ""}
        icon={<Webhook />}
        accent={d && d.webhooks.failed24h > 0 ? "danger" : "success"}
        loading={loading}
        footer={d ? (d.webhooks.lagSec === null ? "Queue lag: n/a" : `Queue lag: ${n(Math.round(d.webhooks.lagSec))}s`) : undefined}
        href="/admin/webhooks"
      />
      <StatTile
        label="AI replies today"
        value={d ? n(d.ai.repliesToday) : ""}
        icon={<Bot />}
        accent="ai"
        loading={loading}
        footer={d ? `Cost today ${usd(d.ai.costTodayUsd)} · month ${usd(d.ai.costMonthUsd)}` : undefined}
        href="/admin/ai-cost"
      />
      <StatTile
        label="AI cost this month"
        value={d ? usd(d.ai.costMonthUsd) : ""}
        icon={<DollarSign />}
        accent="ai"
        loading={loading}
        href="/admin/ai-cost"
      />
      <StatTile
        label="WhatsApp sign-ups (7d)"
        value={wa ? `${n(wa.used)} / ${n(wa.cap)}` : ""}
        icon={<MessageCircle />}
        accent={wa && wa.used >= wa.cap ? "danger" : wa && wa.used / Math.max(1, wa.cap) > 0.8 ? "warning" : "success"}
        loading={loading}
        footer={wa ? `${n(Math.max(0, wa.cap - wa.used))} remaining in the rolling 7-day cap` : undefined}
      />
    </div>
  );
}
