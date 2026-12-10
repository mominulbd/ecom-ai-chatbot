"use client";

import type { ChannelType, DeliveryFailure, WebhookProvider } from "@ecom/contracts";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Clock, Inbox, RotateCcw, Send, Webhook } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { CursorPagination } from "@/components/ui/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatTile } from "@/components/ui/stat-tile";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { useErrorMessage, useToastError } from "@/hooks/use-api-error";
import { ApiError } from "@/lib/api-error";
import { useApiMutation, useApiQuery, useInvalidate } from "@/lib/query";
import { cn } from "@/lib/utils";
import { retryDelivery } from "./admin-api";
import { CHANNEL_NAMES, PROVIDER_NAMES, dateTime, num, relative } from "./admin-format";
import { CopyId, FilterBar, TableSkeletonRows, useCursorPager } from "./admin-ui";

const ALL = "all";

/** Webhooks & delivery failures: dead-letter queue with replay, failed outbound sends with retry. */
export function FailuresConsole() {
  const overview = useApiQuery("adminOverview", undefined, { refetchInterval: 30_000 });
  const o = overview.data;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label="Webhook failures (24h)"
          value={o ? num(o.webhooks.failed24h) : ""}
          icon={<Webhook />}
          accent={o && o.webhooks.failed24h > 0 ? "danger" : "success"}
          loading={overview.isPending}
        />
        <StatTile
          label="Ingest lag"
          value={o ? (o.webhooks.lagSec === null ? "0s" : `${num(Math.round(o.webhooks.lagSec))}s`) : ""}
          icon={<Clock />}
          accent={o && (o.webhooks.lagSec ?? 0) > 900 ? "danger" : o && (o.webhooks.lagSec ?? 0) > 60 ? "warning" : "success"}
          loading={overview.isPending}
          footer="Oldest unprocessed event. Messenger unsubscribes Pages after ~1h of failures."
        />
        <StatTile
          label="Channels broken"
          value={o ? num(o.channels.broken) : ""}
          icon={<Send />}
          accent={o && o.channels.broken > 0 ? "danger" : "success"}
          loading={overview.isPending}
          href="/admin/channels"
        />
      </div>
      <Tabs defaultValue="webhooks">
        <TabsList>
          <TabsTrigger value="webhooks">
            <Webhook /> Webhook dead letters
          </TabsTrigger>
          <TabsTrigger value="delivery">
            <Send /> Delivery failures
          </TabsTrigger>
        </TabsList>
        <TabsContent value="webhooks" className="pt-4">
          <WebhookFailures />
        </TabsContent>
        <TabsContent value="delivery" className="pt-4">
          <DeliveryFailures />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ------------------------------ Webhook failures ------------------------------ */

function WebhookFailures() {
  const [provider, setProvider] = React.useState<string>(ALL);
  const [status, setStatus] = React.useState<"failed" | "ignored">("failed");
  const pager = useCursorPager(`${provider}|${status}`);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const invalidate = useInvalidate();
  const toastError = useToastError();

  const q = useApiQuery(
    "adminWebhookFailures",
    { query: { provider: provider === ALL ? undefined : (provider as WebhookProvider), status, limit: 50, cursor: pager.cursor } },
    { placeholderData: (p) => p },
  );
  React.useEffect(() => setSelected(new Set()), [q.data]);

  const replay = useApiMutation("adminReplayWebhooks", {
    onSuccess: (r) => {
      toast.success(`${num(r.enqueued)} event${r.enqueued === 1 ? "" : "s"} queued for replay`);
      setSelected(new Set());
      void invalidate("adminWebhookFailures", "adminOverview");
    },
    onError: (e) => toastError("Replay failed", e),
  });

  const items = q.data?.items ?? [];
  const allSelected = items.length > 0 && items.every((i) => selected.has(i.id));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="flex flex-col gap-3">
      <FilterBar>
        <Select value={status} onValueChange={(v) => setStatus(v as "failed" | "ignored")}>
          <SelectTrigger size="sm" className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="failed">Failed</SelectItem>
            <SelectItem value="ignored">Ignored</SelectItem>
          </SelectContent>
        </Select>
        <Select value={provider} onValueChange={setProvider}>
          <SelectTrigger size="sm" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All sources</SelectItem>
            <SelectItem value="meta_page">Facebook Page</SelectItem>
            <SelectItem value="meta_instagram">Instagram</SelectItem>
            <SelectItem value="meta_whatsapp">WhatsApp</SelectItem>
          </SelectContent>
        </Select>
        <div className="ms-auto flex items-center gap-2">
          {selected.size > 0 ? <span className="text-13 text-fg-secondary">{num(selected.size)} selected</span> : null}
          <Button
            size="sm"
            leftIcon={<RotateCcw />}
            disabled={selected.size === 0}
            loading={replay.isPending}
            onClick={() => replay.mutate({ body: { ids: [...selected] } })}
          >
            Replay selected
          </Button>
        </div>
      </FilterBar>
      <Card className="overflow-hidden p-0">
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />
        ) : !q.isPending && items.length === 0 ? (
          <EmptyState size="sm" tone="neutral" icon={<CheckCircle2 />} title="Dead-letter queue is empty" description="No webhook events in this state. Ingest is processing normally." />
        ) : (
          <TableContainer className={cn(q.isFetching && !q.isPending && "opacity-70")}>
            <Table className="text-13">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={(v) => setSelected(v ? new Set(items.map((i) => i.id)) : new Set())}
                      aria-label="Select all"
                    />
                  </TableHead>
                  <TableHead>Received</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Tenant</TableHead>
                  <TableHead align="end">Attempts</TableHead>
                  <TableHead>Error</TableHead>
                  <TableHead>Event id</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {q.isPending ? (
                  <TableSkeletonRows cols={7} />
                ) : (
                  items.map((w) => (
                    <TableRow key={w.id} selected={selected.has(w.id)}>
                      <TableCell>
                        <Checkbox checked={selected.has(w.id)} onCheckedChange={() => toggle(w.id)} aria-label={`Select ${w.id}`} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <span className="flex flex-col">
                          <span>{dateTime(w.receivedAt)}</span>
                          {w.lastAttemptAt ? <span className="text-11 text-fg-tertiary">last try {relative(w.lastAttemptAt)}</span> : null}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="flex flex-col">
                          <span>{PROVIDER_NAMES[w.provider] ?? w.provider}</span>
                          {w.object ? <span className="font-mono text-11 text-fg-tertiary">{w.object}</span> : null}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-44">
                        {w.workspaceId ? (
                          <Link href={`/admin/tenants/${w.workspaceId}`} className="truncate hover:underline">
                            {w.workspaceName ?? w.workspaceId}
                          </Link>
                        ) : (
                          <span className="text-fg-tertiary">Unresolved</span>
                        )}
                      </TableCell>
                      <TableCell align="end">{num(w.attempts)}</TableCell>
                      <TableCell className="max-w-96">
                        {w.error ? (
                          <span className="line-clamp-2 font-mono text-11 text-danger-text" title={w.error}>
                            {w.error}
                          </span>
                        ) : (
                          <span className="text-fg-tertiary">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <CopyId value={w.id} />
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

/* ----------------------------- Delivery failures ------------------------------ */

function DeliveryFailures() {
  const [channel, setChannel] = React.useState<string>(ALL);
  const pager = useCursorPager(channel);
  const invalidate = useInvalidate();
  const toastError = useToastError();
  const errorMessage = useErrorMessage();
  const [confirmUnknown, setConfirmUnknown] = React.useState<DeliveryFailure | null>(null);

  const q = useApiQuery(
    "adminDeliveryFailures",
    { query: { channel: channel === ALL ? undefined : (channel as ChannelType), limit: 50, cursor: pager.cursor } },
    { placeholderData: (p) => p },
  );

  const retry = useMutation({
    mutationFn: (v: { messageId: string; confirmUnknown: boolean }) => retryDelivery(v.messageId, v.confirmUnknown),
    onSuccess: () => {
      toast.success("Message re-queued for sending");
      setConfirmUnknown(null);
      void invalidate("adminDeliveryFailures");
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === "CONFLICT" && e.details?.requiresConfirmation) return;
      toastError("Retry failed", e);
    },
  });

  const items = q.data?.items ?? [];

  return (
    <div className="flex flex-col gap-3">
      <FilterBar>
        <Select value={channel} onValueChange={setChannel}>
          <SelectTrigger size="sm" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All channels</SelectItem>
            <SelectItem value="messenger">Messenger</SelectItem>
            <SelectItem value="instagram">Instagram</SelectItem>
            <SelectItem value="whatsapp">WhatsApp</SelectItem>
            <SelectItem value="fb_comments">FB comments</SelectItem>
          </SelectContent>
        </Select>
        <span className="ms-auto text-xs text-fg-tertiary">Message content is never shown here. Open the tenant to investigate.</span>
      </FilterBar>
      <Card className="overflow-hidden p-0">
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />
        ) : !q.isPending && items.length === 0 ? (
          <EmptyState size="sm" tone="neutral" icon={<Inbox />} title="No failed sends" description="Outbound messages are being delivered." />
        ) : (
          <TableContainer className={cn(q.isFetching && !q.isPending && "opacity-70")}>
            <Table className="text-13">
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Tenant</TableHead>
                  <TableHead>Channel</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Error</TableHead>
                  <TableHead>Explanation</TableHead>
                  <TableHead className="w-24" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {q.isPending ? (
                  <TableSkeletonRows cols={7} />
                ) : (
                  items.map((f) => (
                    <TableRow key={f.messageId}>
                      <TableCell className="whitespace-nowrap">
                        <span className="flex flex-col">
                          <span>{dateTime(f.createdAt)}</span>
                          <span className="text-11 text-fg-tertiary capitalize">by {f.senderType}</span>
                        </span>
                      </TableCell>
                      <TableCell className="max-w-44">
                        <Link href={`/admin/tenants/${f.workspaceId}`} className="truncate hover:underline">
                          {f.workspaceName}
                        </Link>
                      </TableCell>
                      <TableCell>{CHANNEL_NAMES[f.channel] ?? f.channel}</TableCell>
                      <TableCell>
                        {f.status === "unknown" ? (
                          <Badge tone="warning" size="sm">
                            Unknown
                          </Badge>
                        ) : (
                          <Badge tone="danger" size="sm">
                            Failed
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="max-w-56">
                        {f.errorCode ? <span className="font-mono text-xs font-medium">{f.errorCode}</span> : null}
                        {f.errorMessage ? (
                          <span className="line-clamp-2 text-11 text-fg-tertiary" title={f.errorMessage}>
                            {f.errorMessage}
                          </span>
                        ) : null}
                        {!f.errorCode && !f.errorMessage ? <span className="text-fg-tertiary">—</span> : null}
                      </TableCell>
                      <TableCell className="max-w-80 text-fg-secondary">{f.explanation ?? <span className="text-fg-tertiary">No known explanation</span>}</TableCell>
                      <TableCell align="end">
                        <Button
                          size="xs"
                          variant="secondary"
                          leftIcon={<RotateCcw />}
                          loading={retry.isPending && retry.variables?.messageId === f.messageId}
                          onClick={() => (f.status === "unknown" ? setConfirmUnknown(f) : retry.mutate({ messageId: f.messageId, confirmUnknown: false }))}
                        >
                          Retry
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

      <Dialog open={confirmUnknown !== null} onOpenChange={(o) => !o && setConfirmUnknown(null)}>
        <DialogContent size="sm">
          <DialogHeader icon={<RotateCcw />}>
            <DialogTitle>Retry a send with unknown outcome?</DialogTitle>
            <DialogDescription>
              The send timed out, so Meta may already have delivered it. Retrying can send the customer the same message twice.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {confirmUnknown ? (
              <p className="text-13 text-fg-secondary">
                <span className="font-medium text-fg">{confirmUnknown.workspaceName}</span> · {CHANNEL_NAMES[confirmUnknown.channel]} ·{" "}
                {dateTime(confirmUnknown.createdAt)}
              </p>
            ) : null}
            {retry.isError && !(retry.error instanceof ApiError && retry.error.code === "CONFLICT") ? (
              <Alert tone="danger" className="mt-3">
                {errorMessage(retry.error)}
              </Alert>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmUnknown(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={retry.isPending}
              onClick={() => confirmUnknown && retry.mutate({ messageId: confirmUnknown.messageId, confirmUnknown: true })}
            >
              Retry anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
