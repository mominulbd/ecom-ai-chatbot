"use client";

import type { AdminTenantDetail as Detail } from "@ecom/contracts";
import {
  Ban,
  Bot,
  Box,
  BookOpen,
  Building2,
  DollarSign,
  Eye,
  Flag,
  MessagesSquare,
  PlayCircle,
  RadioTower,
  RefreshCw,
  ShoppingBag,
  Users,
} from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import { useApiMutation, useApiQuery, useInvalidate, useSetApiData } from "@/lib/query";
import { ActiveImpersonations } from "./active-impersonations";
import { addDays, date, dateTime, dhakaToday, num, relative, usd } from "./admin-format";
import { ChannelLabel, CopyId, HealthBadge, HealthChecks, KeyValue, TableSkeletonRows, TenantStatusBadge, useCursorPager } from "./admin-ui";
import { CostBreakdownChart, CostTrendChart } from "./ai-cost-charts";
import { ImpersonateDialog } from "./impersonate-dialog";
import { ReasonDialog } from "./reason-dialog";

const TABS = ["overview", "members", "channels", "usage", "flags", "audit"] as const;
type Tab = (typeof TABS)[number];

/** Tenant detail: header with actions (impersonate, suspend/reactivate) and Overview / Members / Channels / Usage / Flags / Audit tabs. */
export function TenantDetail({ workspaceId }: { workspaceId: string }) {
  const q = useApiQuery("adminGetTenant", { params: { workspaceId } });
  const [tab, setTab] = React.useState<Tab>("overview");
  const [impersonating, setImpersonating] = React.useState(false);
  const [statusDialog, setStatusDialog] = React.useState(false);
  const setData = useSetApiData();
  const invalidate = useInvalidate();

  const onStatusChanged = (d: Detail) => {
    setData("adminGetTenant", { params: { workspaceId } }, () => d);
    setStatusDialog(false);
    toast.success(d.workspace.status === "suspended" ? "Tenant suspended" : "Tenant reactivated");
    void invalidate("adminListTenants", "adminOverview", "adminAuditLogs");
  };
  const suspend = useApiMutation("adminSuspendTenant", { onSuccess: onStatusChanged });
  const reactivate = useApiMutation("adminReactivateTenant", { onSuccess: onStatusChanged });

  if (q.isError) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Tenant" breadcrumbs={[{ label: "Tenants", href: "/admin/tenants" }, { label: "Tenant" }]} />
        <Card>
          <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />
        </Card>
      </div>
    );
  }

  const d = q.data;
  const ws = d?.workspace;
  const suspended = ws?.status === "suspended";
  const statusMutation = suspended ? reactivate : suspend;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={<Building2 />}
        title={ws ? ws.name : <Skeleton className="h-7 w-56" />}
        breadcrumbs={[{ label: "Tenants", href: "/admin/tenants" }, { label: ws?.name ?? "…" }]}
        meta={
          ws ? (
            <span className="flex flex-wrap items-center gap-2">
              <TenantStatusBadge status={ws.status} />
              <Badge tone="outline" size="sm" className="uppercase">
                {ws.plan}
              </Badge>
              <CopyId value={ws.id} truncate={false} />
              <span className="text-xs text-fg-tertiary">Created {date(ws.createdAt)}</span>
            </span>
          ) : null
        }
        actions={
          ws ? (
            <>
              <Button variant={suspended ? "secondary" : "danger-ghost"} leftIcon={suspended ? <RefreshCw /> : <Ban />} onClick={() => setStatusDialog(true)}>
                {suspended ? "Reactivate" : "Suspend"}
              </Button>
              <Button leftIcon={<Eye />} onClick={() => setImpersonating(true)}>
                Impersonate
              </Button>
            </>
          ) : null
        }
      />

      {ws?.status === "suspended" && ws.suspendedReason ? (
        <div className="rounded-lg border border-danger/30 bg-danger-subtle px-4 py-3 text-13 text-danger-text">
          <span className="font-semibold">Suspended:</span> {ws.suspendedReason}
        </div>
      ) : null}

      <ActiveImpersonations workspaceId={workspaceId} />

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="members">
            Members{d ? <span className="ms-1.5 text-fg-tertiary tabular">{d.members.length}</span> : null}
          </TabsTrigger>
          <TabsTrigger value="channels">
            Channels{d ? <span className="ms-1.5 text-fg-tertiary tabular">{d.channels.length}</span> : null}
          </TabsTrigger>
          <TabsTrigger value="usage">Usage & AI cost</TabsTrigger>
          <TabsTrigger value="flags">Flags</TabsTrigger>
          <TabsTrigger value="audit">Audit log</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="pt-5">
          <OverviewTab d={d} />
        </TabsContent>
        <TabsContent value="members" className="pt-5">
          <MembersTab d={d} />
        </TabsContent>
        <TabsContent value="channels" className="pt-5">
          <ChannelsTab d={d} />
        </TabsContent>
        <TabsContent value="usage" className="pt-5">
          {tab === "usage" ? <UsageTab workspaceId={workspaceId} d={d} /> : null}
        </TabsContent>
        <TabsContent value="flags" className="pt-5">
          <FlagsTab workspaceId={workspaceId} d={d} />
        </TabsContent>
        <TabsContent value="audit" className="pt-5">
          {tab === "audit" ? <AuditTab workspaceId={workspaceId} /> : null}
        </TabsContent>
      </Tabs>

      {ws ? (
        <>
          <ImpersonateDialog open={impersonating} onOpenChange={setImpersonating} workspaceId={ws.id} workspaceName={ws.name} />
          <ReasonDialog
            open={statusDialog}
            onOpenChange={(o) => {
              setStatusDialog(o);
              if (!o) statusMutation.reset();
            }}
            title={suspended ? `Reactivate ${ws.name}?` : `Suspend ${ws.name}?`}
            description={
              suspended
                ? "Members regain access immediately and AI replies resume. The reason is recorded in the tenant's audit log."
                : "Members lose access to the app and API requests are rejected. AI stops replying. The reason is visible to the tenant."
            }
            confirmLabel={suspended ? "Reactivate" : "Suspend tenant"}
            tone={suspended ? "primary" : "danger"}
            icon={suspended ? <RefreshCw /> : <Ban />}
            pending={statusMutation.isPending}
            error={statusMutation.error}
            onConfirm={(reason) => statusMutation.mutate({ params: { workspaceId }, body: { reason } })}
          />
        </>
      ) : null}
    </div>
  );
}

/* --------------------------------- Overview --------------------------------- */

function OverviewTab({ d }: { d: Detail | undefined }) {
  const loading = !d;
  const owner = d?.members.find((m) => m.role === "owner");
  const broken = d?.channels.filter((c) => c.health.level === "broken").length ?? 0;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="AI replies (30d)" value={d ? num(d.usage.aiReplies30d) : ""} icon={<Bot />} accent="ai" loading={loading} />
        <StatTile label="AI cost (30d)" value={d ? usd(d.usage.aiCost30dUsd) : ""} icon={<DollarSign />} accent="ai" loading={loading} />
        <StatTile label="Conversations (30d)" value={d ? num(d.usage.conversations30d) : ""} icon={<MessagesSquare />} loading={loading} />
        <StatTile label="Orders (30d)" value={d ? num(d.usage.orders30d) : ""} icon={<ShoppingBag />} accent="success" loading={loading} />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Workspace" />
          <CardContent>
            {d ? (
              <KeyValue
                items={[
                  { label: "Name", value: d.workspace.name },
                  { label: "Slug", value: <span className="font-mono text-xs">{d.workspace.slug}</span> },
                  { label: "Owner", value: owner ? `${owner.name} · ${owner.email}` : "—" },
                  { label: "Business type", value: d.workspace.businessType ? d.workspace.businessType.replace(/_/g, " ") : "—" },
                  { label: "Phone", value: d.workspace.phone ? <span className="font-mono text-xs">{d.workspace.phone}</span> : "—" },
                  { label: "Plan", value: d.workspace.plan },
                  { label: "Created", value: dateTime(d.workspace.createdAt) },
                ]}
              />
            ) : (
              <div className="flex flex-col gap-3">
                {Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} className="h-4 w-2/3" />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader title="Setup footprint" />
          <CardContent className="flex flex-col gap-3 text-13">
            {d ? (
              <>
                <Row icon={<RadioTower />} label="Channels connected" value={num(d.channels.length)} tone={broken > 0 ? "danger" : undefined} hint={broken > 0 ? `${broken} broken` : undefined} />
                <Row icon={<Users />} label="Members" value={num(d.members.length)} />
                <Row icon={<Box />} label="Products" value={num(d.usage.products)} />
                <Row icon={<BookOpen />} label="Knowledge entries" value={num(d.usage.knowledgeItems)} />
                <Row icon={<Flag />} label="Flag overrides" value={num(d.flags.filter((f) => f.overridden).length)} />
              </>
            ) : (
              Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-4 w-full" />)
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Row({ icon, label, value, hint, tone }: { icon: React.ReactNode; label: string; value: string; hint?: string; tone?: "danger" }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-7 items-center justify-center rounded-md bg-muted text-fg-secondary [&_svg]:size-3.5">{icon}</span>
      <span className="flex-1 text-fg-secondary">{label}</span>
      {hint ? <span className={tone === "danger" ? "text-11 font-medium text-danger-text" : "text-11 text-fg-tertiary"}>{hint}</span> : null}
      <span className="tabular font-semibold">{value}</span>
    </div>
  );
}

/* --------------------------------- Members ---------------------------------- */

function MembersTab({ d }: { d: Detail | undefined }) {
  return (
    <Card className="overflow-hidden p-0">
      <TableContainer>
        <Table className="text-13">
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead>Last login</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!d ? (
              <TableSkeletonRows rows={3} cols={4} />
            ) : (
              d.members.map((m) => (
                <TableRow key={m.userId}>
                  <TableCell>
                    <span className="flex items-center gap-2.5">
                      <Avatar name={m.name} size="sm" />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">{m.name}</span>
                        <span className="truncate text-11 text-fg-tertiary">{m.email}</span>
                      </span>
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge tone={m.role === "owner" ? "brand" : m.role === "admin" ? "info" : "neutral"} size="sm" className="capitalize">
                      {m.role}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-fg-secondary">{date(m.joinedAt)}</TableCell>
                  <TableCell className="text-fg-secondary">{relative(m.lastLoginAt)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Card>
  );
}

/* --------------------------------- Channels --------------------------------- */

function ChannelsTab({ d }: { d: Detail | undefined }) {
  const invalidate = useInvalidate();
  const toastError = useToastError();
  const resub = useApiMutation("adminChannelResubscribe", {
    onSuccess: () => {
      toast.success("Webhooks resubscribed");
      void invalidate("adminGetTenant", "adminChannelHealth");
    },
    onError: (e) => {
      toastError("Resubscribe failed", e);
      void invalidate("adminGetTenant", "adminChannelHealth");
    },
  });
  if (d && d.channels.length === 0) {
    return (
      <Card>
        <EmptyState size="sm" tone="neutral" icon={<RadioTower />} title="No channels connected" description="This tenant hasn't connected Facebook, Instagram or WhatsApp yet." />
      </Card>
    );
  }
  return (
    <Card className="overflow-hidden p-0">
      <TableContainer>
        <Table className="text-13">
          <TableHeader>
            <TableRow>
              <TableHead>Channel</TableHead>
              <TableHead>Health</TableHead>
              <TableHead>Checks</TableHead>
              <TableHead>Last event</TableHead>
              <TableHead>Last error</TableHead>
              <TableHead className="w-32" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {!d ? (
              <TableSkeletonRows rows={2} cols={6} />
            ) : (
              d.channels.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="max-w-64">
                    <ChannelLabel type={c.type} name={c.name} externalId={c.externalId} />
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col items-start gap-1">
                      <HealthBadge level={c.health.level} size="sm" />
                      {c.status !== "active" ? <span className="text-11 text-danger-text">{c.status.replace(/_/g, " ")}</span> : null}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-72">
                    <HealthChecks health={c.health} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-fg-secondary">{relative(c.health.lastEventAt)}</TableCell>
                  <TableCell className="max-w-64">
                    {c.health.lastError ? (
                      <span className="line-clamp-2 text-11 text-danger-text" title={c.health.lastError}>
                        {c.health.lastError}
                      </span>
                    ) : (
                      <span className="text-fg-tertiary">—</span>
                    )}
                  </TableCell>
                  <TableCell align="end">
                    <Button
                      size="xs"
                      variant="secondary"
                      leftIcon={<RefreshCw />}
                      disabled={c.status === "disconnected"}
                      loading={resub.isPending && resub.variables?.params.channelId === c.id}
                      onClick={() => resub.mutate({ params: { channelId: c.id } })}
                    >
                      Resubscribe
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Card>
  );
}

/* ---------------------------------- Usage ----------------------------------- */

function UsageTab({ workspaceId, d }: { workspaceId: string; d: Detail | undefined }) {
  const to = dhakaToday();
  const from = addDays(to, -29);
  const byDay = useApiQuery("adminAiCost", { query: { workspaceId, groupBy: "day", from, to } });
  const byModel = useApiQuery("adminAiCost", { query: { workspaceId, groupBy: "model", from, to } });
  const err = byDay.error ?? byModel.error;
  if (err) {
    return (
      <Card>
        <ErrorState error={err} onRetry={() => void Promise.all([byDay.refetch(), byModel.refetch()])} />
      </Card>
    );
  }
  const totals = byDay.data?.totals;
  const perReply = totals && totals.aiReplies > 0 ? totals.costUsd / totals.aiReplies : null;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="AI cost (30d)" value={totals ? usd(totals.costUsd) : ""} icon={<DollarSign />} accent="ai" loading={!totals} footer={totals ? `৳${num(Math.round(totals.costBdtMinor / 100))} at ${byDay.data?.usdToBdtRate} BDT/USD` : undefined} />
        <StatTile label="AI replies (30d)" value={totals ? num(totals.aiReplies) : ""} icon={<Bot />} accent="ai" loading={!totals} footer={totals ? `${num(totals.calls)} model calls` : undefined} />
        <StatTile label="Cost per AI reply" value={perReply !== null ? usd(perReply) : totals ? "—" : ""} icon={<PlayCircle />} loading={!totals} />
        <StatTile
          label="Tokens (in / out)"
          value={totals ? `${num(Math.round(totals.inputTokens / 1000))}k / ${num(Math.round(totals.outputTokens / 1000))}k` : ""}
          loading={!totals}
          footer={totals ? `${num(Math.round(totals.cachedInputTokens / 1000))}k cached input` : undefined}
        />
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Daily AI cost" description={`${from} → ${to} (Asia/Dhaka)`} />
          <CardContent>{byDay.data ? <CostTrendChart rows={byDay.data.rows} /> : <Skeleton className="h-[280px] w-full" shape="block" />}</CardContent>
        </Card>
        <Card>
          <CardHeader title="By model" />
          <CardContent>
            {!byModel.data ? (
              <Skeleton className="h-40 w-full" shape="block" />
            ) : byModel.data.rows.length === 0 ? (
              <EmptyState size="sm" tone="ai" icon={<Bot />} title="No AI usage" description="No model calls in the last 30 days." />
            ) : (
              <div className="flex flex-col gap-3">
                <CostBreakdownChart rows={byModel.data.rows} />
                <div className="flex flex-col divide-y divide-line-subtle text-13">
                  {byModel.data.rows.map((r) => (
                    <div key={r.key} className="flex items-center justify-between gap-3 py-1.5">
                      <span className="truncate font-mono text-xs">{r.label}</span>
                      <span className="tabular text-fg-secondary">{num(r.calls)} calls</span>
                      <span className="tabular font-medium">{usd(r.costUsd)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      {d ? <p className="text-xs text-fg-tertiary">Conversations (30d): {num(d.usage.conversations30d)} · Orders (30d): {num(d.usage.orders30d)}</p> : null}
    </div>
  );
}

/* ---------------------------------- Flags ----------------------------------- */

function FlagsTab({ workspaceId, d }: { workspaceId: string; d: Detail | undefined }) {
  const invalidate = useInvalidate();
  const toastError = useToastError();
  const onDone = () => void invalidate("adminGetTenant", "adminListFlags");
  const set = useApiMutation("adminSetFlagOverride", { onSuccess: onDone, onError: (e) => toastError("Could not set override", e) });
  const del = useApiMutation("adminDeleteFlagOverride", { onSuccess: onDone, onError: (e) => toastError("Could not remove override", e) });
  const flags = useApiQuery("adminListFlags");

  if (!d || !flags.data) {
    return (
      <Card className="p-5">
        <div className="flex flex-col gap-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      </Card>
    );
  }
  const meta = new Map(flags.data.items.map((f) => [f.key, f]));
  return (
    <Card className="overflow-hidden p-0">
      <div className="divide-y divide-line-subtle">
        {d.flags.map((f) => {
          const g = meta.get(f.key);
          const busy = (set.isPending && set.variables?.params.key === f.key) || (del.isPending && del.variables?.params.key === f.key);
          return (
            <div key={f.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-13 font-medium">{f.key}</span>
                  {g?.isKillSwitch ? (
                    <Badge tone="warning" size="sm">
                      Kill switch
                    </Badge>
                  ) : null}
                  {f.overridden ? (
                    <Badge tone="brand" size="sm">
                      Override
                    </Badge>
                  ) : (
                    <Badge tone="outline" size="sm">
                      Global{g && g.rolloutPercent < 100 ? ` · ${g.rolloutPercent}% rollout` : ""}
                    </Badge>
                  )}
                </span>
                {g?.description ? <span className="text-xs text-fg-tertiary">{g.description}</span> : null}
              </div>
              {f.overridden ? (
                <Button size="xs" variant="ghost" disabled={busy} onClick={() => del.mutate({ params: { key: f.key, workspaceId } })}>
                  Reset to global
                </Button>
              ) : null}
              <Switch
                checked={f.enabled}
                disabled={busy || (g?.isKillSwitch === true && g.enabled === false)}
                onCheckedChange={(enabled) => set.mutate({ params: { key: f.key, workspaceId }, body: { enabled, reason: "Set from tenant detail" } })}
                aria-label={`${f.key} for this tenant`}
              />
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ---------------------------------- Audit ----------------------------------- */

function AuditTab({ workspaceId }: { workspaceId: string }) {
  const pager = useCursorPager(workspaceId);
  const q = useApiQuery("adminAuditLogs", { query: { workspaceId, limit: 25, cursor: pager.cursor } }, { placeholderData: (p) => p });
  if (q.isError) {
    return (
      <Card>
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      </Card>
    );
  }
  const items = q.data?.items ?? [];
  return (
    <Card className="overflow-hidden p-0">
      {!q.isPending && items.length === 0 ? (
        <EmptyState size="sm" tone="neutral" icon={<BookOpen />} title="No audit entries" description="Actions by members, AI and support appear here." />
      ) : (
        <TableContainer>
          <Table className="text-13">
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>Reason / details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {q.isPending ? (
                <TableSkeletonRows rows={6} cols={5} />
              ) : (
                items.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="whitespace-nowrap text-fg-secondary">{dateTime(a.createdAt)}</TableCell>
                    <TableCell>
                      <span className="flex flex-col">
                        <span className="font-medium">{a.actor?.name ?? (a.actorType === "ai" ? "AI" : "System")}</span>
                        <span className="text-11 text-fg-tertiary">{a.actorType.replace(/_/g, " ")}</span>
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge tone={a.actorType === "platform_admin" ? "warning" : "neutral"} size="sm" className="font-mono">
                        {a.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-48">
                      {a.targetType ? (
                        <span className="flex flex-col">
                          <span className="text-fg-secondary">{a.targetType}</span>
                          {a.targetId ? <span className="truncate font-mono text-11 text-fg-tertiary">{a.targetId}</span> : null}
                        </span>
                      ) : (
                        <span className="text-fg-tertiary">—</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-80">
                      {a.reason ? <span className="line-clamp-2">{a.reason}</span> : null}
                      {a.diff ? (
                        <code className="line-clamp-2 break-all font-mono text-11 text-fg-tertiary" title={JSON.stringify(a.diff)}>
                          {JSON.stringify(a.diff)}
                        </code>
                      ) : null}
                      {!a.reason && !a.diff ? <span className="text-fg-tertiary">—</span> : null}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {items.length > 0 || pager.hasPrevious ? (
        <div className="border-t border-line px-4 py-2.5">
          <CursorPagerBar pager={pager} next={q.data?.nextCursor ?? null} loading={q.isFetching} />
        </div>
      ) : null}
    </Card>
  );
}

function CursorPagerBar({ pager, next, loading }: { pager: ReturnType<typeof useCursorPager>; next: string | null; loading: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 text-13">
      <span className="text-fg-tertiary">Page {pager.page}</span>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={!pager.hasPrevious || loading} onClick={pager.previous}>
          Previous
        </Button>
        <Button size="sm" variant="secondary" disabled={!next || loading} onClick={() => pager.next(next)}>
          Next
        </Button>
      </div>
    </div>
  );
}
