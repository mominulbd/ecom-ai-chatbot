"use client";

import { InboxEvent, RT_CHANNELS, type ChannelConnection, type ChannelHealth } from "@ecom/contracts";
import { Activity, CheckCircle2, Plug, PlayCircle, ShieldAlert, Unplug } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Card, CardHeader } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { toast } from "@/components/ui/toast";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { useRealtimeChannel } from "@/lib/realtime";
import { useApiMutation, useApiQuery, useInvalidate, useSetApiData } from "@/lib/query";
import { useSession } from "@/lib/session";
import { FLOW_FOR } from "../_lib/channel-meta";
import type { MetaClientConfig } from "../_lib/meta-config";
import { ConnectCards } from "./connect-cards";
import { ConnectFlowsProvider, useConnectFlows } from "./connect-flows";
import { ConnectionRow } from "./connection-row";
import { HealthSheet } from "./health-sheet";

export function ChannelsView({ meta }: { meta: MetaClientConfig }) {
  return (
    <ConnectFlowsProvider meta={meta}>
      <ChannelsContent />
    </ConnectFlowsProvider>
  );
}

function ListSkeleton() {
  return (
    <ul className="divide-y divide-line">
      {Array.from({ length: 3 }, (_, i) => (
        <li key={i} className="flex items-center gap-3.5 px-5 py-4">
          <Skeleton shape="circle" className="size-12" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-3 w-72" />
          </div>
          <Skeleton className="hidden h-6 w-20 rounded-full md:block" />
          <Skeleton className="hidden h-8 w-28 rounded-lg md:block" />
        </li>
      ))}
    </ul>
  );
}

function ChannelsContent() {
  const t = useTranslations("channels");
  const tc = useTranslations("common.actions");
  const fmt = useFormat();
  const errorMessage = useErrorMessage();
  const { can, workspaceId } = useSession();
  const canManage = can("owner", "admin");
  const { start, pending } = useConnectFlows();
  const invalidate = useInvalidate();
  const setData = useSetApiData();

  const channels = useApiQuery("listChannels", undefined, { refetchInterval: 120_000 });
  const items = React.useMemo(() => channels.data?.items ?? [], [channels.data]);

  const [healthId, setHealthId] = React.useState<string | null>(null);
  const [renameTarget, setRenameTarget] = React.useState<ChannelConnection | null>(null);
  const [renameValue, setRenameValue] = React.useState("");
  const [disconnectTarget, setDisconnectTarget] = React.useState<ChannelConnection | null>(null);
  const [aiPendingId, setAiPendingId] = React.useState<string | null>(null);

  useRealtimeChannel(
    workspaceId ? RT_CHANNELS.inbox(workspaceId) : null,
    InboxEvent,
    (event) => {
      if (event.type === "channel.health_changed") void invalidate("listChannels");
    },
    { onResync: () => void invalidate("listChannels") },
  );

  const patchHealth = React.useCallback(
    (channelId: string, health: ChannelHealth) =>
      setData("listChannels", undefined, (old) => (old ? { items: old.items.map((c) => (c.id === channelId ? { ...c, health } : c)) } : old)),
    [setData],
  );

  const update = useApiMutation("updateChannel");
  const disconnect = useApiMutation("disconnectChannel");
  const check = useApiMutation("channelHealth");
  const resubscribe = useApiMutation("channelResubscribe");

  // Managers force a fresh check (POST resubscribe also re-subscribes missing webhooks); agents read the
  // stored snapshot, which the API refreshes when it is older than a few minutes.
  const runCheck = (channel: ChannelConnection) =>
    (canManage ? resubscribe : check).mutate(
      { params: { channelId: channel.id } },
      {
        onSuccess: (health) => {
          patchHealth(channel.id, health);
          void invalidate("listChannels");
          toast.success(t("toasts.healthChecked"));
        },
        onError: (e) => toast.error(t("toasts.healthFailed"), { description: errorMessage(e) }),
      },
    );

  const runResubscribe = (channel: ChannelConnection) =>
    resubscribe.mutate(
      { params: { channelId: channel.id } },
      {
        onSuccess: (health) => {
          patchHealth(channel.id, health);
          void invalidate("listChannels");
          toast.success(t("toasts.healthChecked"));
        },
        onError: (e) => toast.error(t("toasts.healthFailed"), { description: errorMessage(e) }),
      },
    );

  const toggleAi = (channel: ChannelConnection, on: boolean) => {
    setAiPendingId(channel.id);
    setData("listChannels", undefined, (old) => (old ? { items: old.items.map((c) => (c.id === channel.id ? { ...c, aiEnabled: on } : c)) } : old));
    update.mutate(
      { params: { channelId: channel.id }, body: { aiEnabled: on } },
      {
        onSuccess: () => toast.success(on ? t("toasts.aiOn") : t("toasts.aiOff")),
        onError: (e) => {
          setData("listChannels", undefined, (old) => (old ? { items: old.items.map((c) => (c.id === channel.id ? { ...c, aiEnabled: !on } : c)) } : old));
          toast.error(t("toasts.updateFailed"), { description: errorMessage(e) });
        },
        onSettled: () => setAiPendingId(null),
      },
    );
  };

  const submitRename = () => {
    if (!renameTarget || !renameValue.trim()) return;
    update.mutate(
      { params: { channelId: renameTarget.id }, body: { name: renameValue.trim() } },
      {
        onSuccess: () => {
          toast.success(t("toasts.renamed"));
          setRenameTarget(null);
          void invalidate("listChannels");
        },
        onError: (e) => toast.error(t("toasts.updateFailed"), { description: errorMessage(e) }),
      },
    );
  };

  const confirmDisconnect = () => {
    if (!disconnectTarget) return;
    disconnect.mutate(
      { params: { channelId: disconnectTarget.id } },
      {
        onSuccess: () => {
          toast.success(t("toasts.disconnected"));
          setDisconnectTarget(null);
          if (healthId === disconnectTarget.id) setHealthId(null);
          void invalidate("listChannels", "homeSetup");
        },
        onError: (e) => toast.error(t("toasts.disconnectFailed"), { description: errorMessage(e) }),
      },
    );
  };

  const healthChannel = items.find((c) => c.id === healthId) ?? null;
  const connectedAccounts = items.length;
  const healthy = items.filter((c) => c.health.level === "healthy" && c.status === "active").length;
  const attention = connectedAccounts - healthy;
  const lastEvent = items
    .map((c) => c.health.lastEventAt)
    .filter((x): x is string => Boolean(x))
    .sort()
    .at(-1);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={<Plug />}
        title={t("title")}
        description={t("description")}
        actions={
          <Link href="/tutorials" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <PlayCircle className="text-ai" />
            {t("helpLink")}
          </Link>
        }
      />

      {!canManage ? <Alert tone="info">{t("readOnlyNotice")}</Alert> : null}

      {items.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label={t("summary.connected")} value={fmt.number(connectedAccounts)} icon={<Plug />} accent="brand" />
          <StatTile label={t("summary.healthy")} value={fmt.number(healthy)} icon={<CheckCircle2 />} accent="success" />
          <StatTile label={t("summary.attention")} value={fmt.number(attention)} icon={<ShieldAlert />} accent={attention > 0 ? "warning" : "info"} />
          <StatTile label={t("summary.lastEvent")} value={lastEvent ? fmt.relativeShort(lastEvent) : "—"} icon={<Activity />} accent="info" comparison={lastEvent ? undefined : t("summary.never")} />
        </div>
      ) : null}

      <ConnectCards channels={items} canManage={canManage} />

      <Card className="overflow-hidden">
        <CardHeader icon={<Activity />} title={t("list.title")} description={t("list.description")} className="border-b border-line pb-4" />
        {channels.isPending ? (
          <ListSkeleton />
        ) : channels.isError ? (
          <ErrorState size="sm" error={channels.error} onRetry={() => void channels.refetch()} retrying={channels.isFetching} />
        ) : items.length === 0 ? (
          <EmptyState
            size="md"
            icon={<Unplug />}
            title={t("list.emptyTitle")}
            description={t("list.emptyDescription")}
            actions={
              canManage ? (
                <Button leftIcon={<Plug />} loading={pending === "facebook"} onClick={() => start("facebook")}>
                  {t("cards.facebook.connect")}
                </Button>
              ) : null
            }
          />
        ) : (
          <ul className="divide-y divide-line">
            {items.map((c) => (
              <ConnectionRow
                key={c.id}
                channel={c}
                canManage={canManage}
                aiPending={aiPendingId === c.id}
                reconnecting={pending === FLOW_FOR[c.type]}
                onToggleAi={(on) => toggleAi(c, on)}
                onOpenHealth={() => setHealthId(c.id)}
                onCheck={() => runCheck(c)}
                onResubscribe={() => runResubscribe(c)}
                onReconnect={() => start(FLOW_FOR[c.type])}
                onRename={() => {
                  setRenameTarget(c);
                  setRenameValue(c.name);
                }}
                onDisconnect={() => setDisconnectTarget(c)}
              />
            ))}
          </ul>
        )}
      </Card>

      <HealthSheet
        channel={healthChannel}
        onOpenChange={(open) => !open && setHealthId(null)}
        canManage={canManage}
        checking={check.isPending || (resubscribe.isPending && !canManage)}
        resubscribing={resubscribe.isPending}
        onCheck={() => healthChannel && runCheck(healthChannel)}
        onResubscribe={() => healthChannel && runResubscribe(healthChannel)}
        onReconnect={() => healthChannel && start(FLOW_FOR[healthChannel.type])}
      />

      <Dialog open={renameTarget !== null} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent size="sm" closeLabel={tc("close")}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitRename();
            }}
          >
            <DialogHeader>
              <DialogTitle>{t("rename.title")}</DialogTitle>
              <DialogDescription className="sr-only">{t("rename.label")}</DialogDescription>
            </DialogHeader>
            <DialogBody>
              <Field label={t("rename.label")}>
                <Input value={renameValue} maxLength={120} onChange={(e) => setRenameValue(e.target.value)} autoFocus />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setRenameTarget(null)}>
                {tc("cancel")}
              </Button>
              <Button type="submit" loading={update.isPending} disabled={!renameValue.trim()}>
                {t("rename.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={disconnectTarget !== null} onOpenChange={(open) => !open && !disconnect.isPending && setDisconnectTarget(null)}>
        <DialogContent size="sm" closeLabel={tc("close")}>
          {disconnectTarget ? (
            <>
              <DialogHeader icon={<Unplug />}>
                <DialogTitle>{t("disconnect.title", { name: disconnectTarget.name })}</DialogTitle>
                <DialogDescription>{t("disconnect.description", { type: t(`types.${disconnectTarget.type}`) })}</DialogDescription>
              </DialogHeader>
              <DialogBody className="flex flex-col gap-2 text-13 text-fg-secondary">
                {disconnectTarget.type === "messenger" || disconnectTarget.type === "fb_comments" ? <p>{t("disconnect.pageNote")}</p> : null}
                <p>{t("disconnect.typeToConfirm")}</p>
              </DialogBody>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setDisconnectTarget(null)} disabled={disconnect.isPending}>
                  {tc("cancel")}
                </Button>
                <Button variant="danger" loading={disconnect.isPending} onClick={confirmDisconnect}>
                  {t("disconnect.confirm")}
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
