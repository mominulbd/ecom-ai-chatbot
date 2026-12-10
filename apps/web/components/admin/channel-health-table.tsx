"use client";

import { AdminEvent, RT_CHANNELS, type AdminChannelHealthItem, type ChannelType, type HealthLevel } from "@ecom/contracts";
import { RefreshCw, ShieldCheck, SearchX } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { CursorPagination } from "@/components/ui/pagination";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import { useApiMutation, useApiQuery, useInvalidate } from "@/lib/query";
import { useRealtimeChannel } from "@/lib/realtime";
import { cn } from "@/lib/utils";
import { relative } from "./admin-format";
import { ChannelLabel, FilterBar, HealthBadge, HealthChecks, TableSkeletonRows, useCursorPager } from "./admin-ui";

type LevelFilter = "all" | HealthLevel;
const ALL = "all";

/** Every live Meta connection across tenants, worst first, with force-resubscribe. */
export function ChannelHealthTable() {
  const [level, setLevel] = React.useState<LevelFilter>("all");
  const [type, setType] = React.useState<string>(ALL);
  const pager = useCursorPager(`${level}|${type}`);
  const invalidate = useInvalidate();
  const toastError = useToastError();

  const q = useApiQuery(
    "adminChannelHealth",
    {
      query: {
        level: level === "all" ? undefined : level,
        type: type === ALL ? undefined : (type as ChannelType),
        limit: 50,
        cursor: pager.cursor,
      },
    },
    { placeholderData: (p) => p, refetchInterval: 60_000 },
  );
  const counts = useApiQuery("adminOverview", undefined, { staleTime: 30_000 });

  // Live health changes from the worker / health checker.
  useRealtimeChannel(RT_CHANNELS.admin(), AdminEvent, (e) => {
    if (e.type === "channel.health_changed") void invalidate("adminChannelHealth", "adminOverview");
  });

  const resub = useApiMutation("adminChannelResubscribe", {
    onSuccess: (item: AdminChannelHealthItem) => {
      toast.success(`Resubscribed ${item.name}`);
      void invalidate("adminChannelHealth", "adminOverview");
    },
    onError: (e) => {
      toastError("Resubscribe failed", e);
      void invalidate("adminChannelHealth");
    },
  });

  const items = q.data?.items ?? [];
  const c = counts.data?.channels;

  return (
    <div className="flex flex-col gap-4">
      <FilterBar>
        <SegmentedControl<LevelFilter>
          label="Health"
          value={level}
          onValueChange={setLevel}
          options={[
            { value: "all", label: c ? `All · ${c.total}` : "All" },
            { value: "broken", label: c ? `Broken · ${c.broken}` : "Broken" },
            { value: "at_risk", label: c ? `At risk · ${c.atRisk}` : "At risk" },
            { value: "healthy", label: "Healthy" },
          ]}
        />
        <Select value={type} onValueChange={setType}>
          <SelectTrigger size="sm" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All channel types</SelectItem>
            <SelectItem value="messenger">Messenger</SelectItem>
            <SelectItem value="fb_comments">FB comments</SelectItem>
            <SelectItem value="instagram">Instagram</SelectItem>
            <SelectItem value="whatsapp">WhatsApp</SelectItem>
          </SelectContent>
        </Select>
        {c ? (
          <span className="ms-auto text-xs text-fg-tertiary">
            {c.disconnects24h} disconnect{c.disconnects24h === 1 ? "" : "s"} in the last 24h
          </span>
        ) : null}
      </FilterBar>

      <Card className="overflow-hidden p-0">
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />
        ) : !q.isPending && items.length === 0 ? (
          level === "all" && type === ALL ? (
            <EmptyState size="md" icon={<ShieldCheck />} title="No connected channels" description="Connections appear here once tenants connect Facebook, Instagram or WhatsApp." />
          ) : (
            <EmptyState size="sm" tone="neutral" icon={level === "broken" || level === "at_risk" ? <ShieldCheck /> : <SearchX />} title={level === "broken" ? "Nothing is broken" : "No channels match"} description={level === "broken" || level === "at_risk" ? "All good. Every connection in this filter is healthy." : "Try another filter."} />
          )
        ) : (
          <TableContainer className={cn(q.isFetching && !q.isPending && "opacity-70 transition-opacity")}>
            <Table className="text-13">
              <TableHeader>
                <TableRow>
                  <TableHead>Connection</TableHead>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Health</TableHead>
                  <TableHead>Checks</TableHead>
                  <TableHead>Last event</TableHead>
                  <TableHead>Last error</TableHead>
                  <TableHead className="w-32" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {q.isPending ? (
                  <TableSkeletonRows cols={7} />
                ) : (
                  items.map((ch) => (
                    <TableRow key={ch.id}>
                      <TableCell className="max-w-64">
                        <ChannelLabel type={ch.type} name={ch.name} externalId={ch.externalId} />
                      </TableCell>
                      <TableCell className="max-w-48">
                        <Link href={`/admin/tenants/${ch.workspaceId}`} className="truncate font-medium hover:underline">
                          {ch.workspaceName}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <HealthBadge level={ch.health.level} size="sm" />
                          {ch.status !== "active" ? (
                            <Badge tone="danger" size="sm" className="capitalize">
                              {ch.status.replace(/_/g, " ")}
                            </Badge>
                          ) : null}
                          {ch.health.whatsapp ? (
                            <span className="text-11 text-fg-tertiary">
                              Quality {ch.health.whatsapp.qualityRating}
                              {ch.health.whatsapp.messagingTier ? ` · ${ch.health.whatsapp.messagingTier}` : ""}
                              {ch.health.whatsapp.coexistence ? " · Coexistence" : ""}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-72">
                        <HealthChecks health={ch.health} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-fg-secondary">{relative(ch.health.lastEventAt)}</TableCell>
                      <TableCell className="max-w-64">
                        {ch.health.lastError ? (
                          <span className="flex flex-col">
                            <span className="line-clamp-2 text-11 text-danger-text" title={ch.health.lastError}>
                              {ch.health.lastError}
                            </span>
                            {ch.health.lastErrorAt ? <span className="text-11 text-fg-tertiary">{relative(ch.health.lastErrorAt)}</span> : null}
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
                          disabled={ch.status === "disconnected"}
                          loading={resub.isPending && resub.variables?.params.channelId === ch.id}
                          onClick={() => resub.mutate({ params: { channelId: ch.id } })}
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
        )}
        {items.length > 0 || pager.hasPrevious ? (
          <div className="border-t border-line px-4 py-2.5">
            <CursorPagination
              hasPrevious={pager.hasPrevious}
              hasNext={Boolean(q.data?.nextCursor)}
              onPrevious={pager.previous}
              onNext={() => pager.next(q.data?.nextCursor ?? null)}
              loading={q.isFetching}
              summary={`Page ${pager.page}`}
            />
          </div>
        ) : null}
      </Card>
    </div>
  );
}
