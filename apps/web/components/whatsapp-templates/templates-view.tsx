"use client";

import { InboxEvent, RT_CHANNELS, type WaTemplateStatus, type WhatsAppTemplate } from "@ecom/contracts";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  FileText,
  Hash,
  Languages,
  MessageSquareText,
  MoreHorizontal,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Unplug,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Card, CardHeader } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { IconButton } from "@/components/ui/icon-button";
import { PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { toast } from "@/components/ui/toast";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { useRealtimeChannel } from "@/lib/realtime";
import { useApiMutation, useApiQuery, useInvalidate } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { QualityIndicator, TemplateStatusBadge } from "./template-meta";
import { TemplatePreview, TemplateText } from "./template-preview";

type StatusFilter = "all" | "APPROVED" | "PENDING" | "REJECTED" | "attention";
const ATTENTION: WaTemplateStatus[] = ["PAUSED", "DISABLED", "FLAGGED", "LIMIT_EXCEEDED", "IN_APPEAL"];

export function TemplatesView({ initialChannelId }: { initialChannelId: string | null }) {
  const t = useTranslations("channels.templates");
  const tc = useTranslations("common.actions");
  const fmt = useFormat();
  const errorMessage = useErrorMessage();
  const { can, workspaceId } = useSession();
  const canManage = can("owner", "admin");
  const invalidate = useInvalidate();

  const channels = useApiQuery("listChannels");
  const waChannels = React.useMemo(() => (channels.data?.items ?? []).filter((c) => c.type === "whatsapp"), [channels.data]);
  const [channelId, setChannelId] = React.useState<string | null>(initialChannelId);
  React.useEffect(() => {
    if (!channelId && waChannels[0]) setChannelId(waChannels[0].id);
  }, [channelId, waChannels]);
  const channel = waChannels.find((c) => c.id === channelId) ?? null;

  const templates = useApiQuery("listWhatsAppTemplates", { query: channelId ? { channelConnectionId: channelId } : {} }, { enabled: Boolean(channelId) });
  const items = React.useMemo(() => templates.data?.items ?? [], [templates.data]);

  const [filter, setFilter] = React.useState<StatusFilter>("all");
  const [q, setQ] = React.useState("");
  const [previewId, setPreviewId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<WhatsAppTemplate | null>(null);

  useRealtimeChannel(
    workspaceId ? RT_CHANNELS.inbox(workspaceId) : null,
    InboxEvent,
    (event) => {
      if (event.type === "whatsapp_template.updated" || event.type === "whatsapp_template.removed") void invalidate("listWhatsAppTemplates");
    },
    { onResync: () => void invalidate("listWhatsAppTemplates") },
  );

  const sync = useApiMutation("syncWhatsAppTemplates");
  const remove = useApiMutation("deleteWhatsAppTemplate");

  const runSync = () =>
    sync.mutate(
      { body: channelId ? { channelConnectionId: channelId } : {} },
      {
        onSuccess: (r) => {
          void invalidate("listWhatsAppTemplates");
          toast.success(t("toasts.synced"), {
            description: t("toasts.syncedDetail", { created: fmt.number(r.created), updated: fmt.number(r.updated), removed: fmt.number(r.removed) }),
          });
        },
        onError: (e) => toast.error(t("toasts.syncFailed"), { description: errorMessage(e) }),
      },
    );

  const confirmDelete = () => {
    if (!deleteTarget) return;
    remove.mutate(
      { params: { templateId: deleteTarget.id } },
      {
        onSuccess: () => {
          toast.success(t("toasts.deleted", { name: deleteTarget.name }));
          if (previewId === deleteTarget.id) setPreviewId(null);
          setDeleteTarget(null);
          void invalidate("listWhatsAppTemplates");
        },
        onError: (e) => toast.error(t("toasts.deleteFailed"), { description: errorMessage(e) }),
      },
    );
  };

  const counts = {
    approved: items.filter((i) => i.status === "APPROVED").length,
    pending: items.filter((i) => i.status === "PENDING").length,
    rejected: items.filter((i) => i.status === "REJECTED").length,
    attention: items.filter((i) => ATTENTION.includes(i.status)).length,
  };
  const needle = q.trim().toLowerCase();
  const visible = items.filter((i) => {
    if (filter === "attention" ? !ATTENTION.includes(i.status) : filter !== "all" && i.status !== filter) return false;
    if (!needle) return true;
    return i.name.includes(needle) || i.components.body.text.toLowerCase().includes(needle);
  });
  const preview = items.find((i) => i.id === previewId) ?? null;
  const newHref = `/channels/whatsapp/templates/new${channelId ? `?channel=${channelId}` : ""}`;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[{ label: t("breadcrumb"), href: "/channels" }, { label: t("title") }]}
        icon={<MessageSquareText />}
        title={t("title")}
        description={t("description")}
        actions={
          canManage && channel ? (
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" leftIcon={<RefreshCw />} loading={sync.isPending} onClick={runSync}>
                {t("actions.sync")}
              </Button>
              <Link href={newHref} className={buttonVariants({ size: "sm" })}>
                <Plus />
                {t("actions.create")}
              </Link>
            </div>
          ) : null
        }
      />

      {channels.isPending ? (
        <Skeleton shape="block" className="h-40 rounded-xl" />
      ) : channels.isError ? (
        <ErrorState error={channels.error} onRetry={() => void channels.refetch()} />
      ) : waChannels.length === 0 ? (
        <Card>
          <EmptyState
            size="lg"
            icon={<Unplug />}
            title={t("noChannel.title")}
            description={t("noChannel.description")}
            actions={
              <Link href="/channels" className={buttonVariants({})}>
                {t("noChannel.action")}
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          <Alert tone="info" title={t("intro.title")}>
            {t("intro.body")}
          </Alert>

          {!canManage ? <Alert tone="info">{t("readOnly")}</Alert> : null}

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            {waChannels.length > 1 ? (
              <Select value={channelId ?? undefined} onValueChange={(v) => setChannelId(v)}>
                <SelectTrigger size="sm" className="lg:w-72" aria-label={t("channelLabel")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {waChannels.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                      {c.username ? ` · ${c.username}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : channel ? (
              <div className="flex items-center gap-2 text-13 text-fg-secondary">
                <span className="size-2 rounded-full bg-ch-whatsapp" />
                <span className="font-medium text-fg">{channel.name}</span>
                {channel.username ? <span className="font-mono text-xs">{channel.username}</span> : null}
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label={t("summary.approved")} value={fmt.number(counts.approved)} icon={<CheckCircle2 />} accent="success" loading={templates.isPending} />
            <StatTile label={t("summary.pending")} value={fmt.number(counts.pending)} icon={<Clock3 />} accent="warning" loading={templates.isPending} />
            <StatTile label={t("summary.rejected")} value={fmt.number(counts.rejected)} icon={<ShieldAlert />} accent={counts.rejected ? "danger" : "info"} loading={templates.isPending} />
            <StatTile label={t("summary.attention")} value={fmt.number(counts.attention)} icon={<AlertTriangle />} accent={counts.attention ? "warning" : "info"} loading={templates.isPending} />
          </div>

          <Card className="overflow-hidden">
            <CardHeader
              icon={<FileText />}
              title={t("list.title")}
              description={t("list.description")}
              className="border-b border-line pb-4"
              actions={
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <SegmentedControl
                    size="sm"
                    label={t("list.filterLabel")}
                    value={filter}
                    onValueChange={setFilter}
                    options={[
                      { value: "all", label: t("list.filters.all") },
                      { value: "APPROVED", label: t("status.APPROVED") },
                      { value: "PENDING", label: t("status.PENDING") },
                      { value: "REJECTED", label: t("status.REJECTED") },
                      { value: "attention", label: t("list.filters.attention") },
                    ]}
                  />
                  <SearchInput size="sm" value={q} onValueChange={setQ} placeholder={t("list.search")} className="sm:w-56" />
                </div>
              }
            />
            {templates.isPending ? (
              <ul className="divide-y divide-line">
                {Array.from({ length: 4 }, (_, i) => (
                  <li key={i} className="flex items-start gap-4 px-5 py-4">
                    <div className="flex flex-1 flex-col gap-2">
                      <Skeleton className="h-4 w-56" />
                      <Skeleton className="h-3 w-full max-w-lg" />
                    </div>
                    <Skeleton className="h-6 w-20 rounded-full" />
                  </li>
                ))}
              </ul>
            ) : templates.isError ? (
              <ErrorState size="sm" error={templates.error} onRetry={() => void templates.refetch()} retrying={templates.isFetching} />
            ) : items.length === 0 ? (
              <EmptyState
                size="md"
                icon={<MessageSquareText />}
                title={t("list.emptyTitle")}
                description={t("list.emptyDescription")}
                actions={
                  canManage ? (
                    <div className="flex flex-wrap justify-center gap-2">
                      <Link href={newHref} className={buttonVariants({})}>
                        <Plus />
                        {t("actions.create")}
                      </Link>
                      <Button variant="secondary" leftIcon={<RefreshCw />} loading={sync.isPending} onClick={runSync}>
                        {t("actions.syncExisting")}
                      </Button>
                    </div>
                  ) : null
                }
              />
            ) : visible.length === 0 ? (
              <EmptyState size="sm" tone="neutral" icon={<FileText />} title={t("list.noMatch")} />
            ) : (
              <ul className="divide-y divide-line">
                {visible.map((tpl) => (
                  <TemplateRow
                    key={tpl.id}
                    template={tpl}
                    canManage={canManage}
                    onOpen={() => setPreviewId(tpl.id)}
                    onDelete={() => setDeleteTarget(tpl)}
                  />
                ))}
              </ul>
            )}
          </Card>
        </>
      )}

      <Sheet open={preview !== null} onOpenChange={(open) => !open && setPreviewId(null)}>
        <SheetContent width="md" closeLabel={tc("close")}>
          {preview ? (
            <>
              <SheetHeader>
                <SheetTitle className="font-mono">{preview.name}</SheetTitle>
                <SheetDescription>{t("detail.description")}</SheetDescription>
              </SheetHeader>
              <SheetBody className="flex flex-col gap-5">
                <div className="flex flex-wrap items-center gap-2">
                  <TemplateStatusBadge status={preview.status} />
                  <Badge tone="outline">{t(`category.${preview.category}`)}</Badge>
                  <Badge tone="outline" icon={<Languages className="size-3" />}>
                    {preview.language}
                  </Badge>
                  <QualityIndicator quality={preview.qualityRating} withLabel />
                </div>
                {preview.rejectedReason ? (
                  <Alert tone={preview.status === "REJECTED" ? "danger" : "warning"} title={t("detail.reasonTitle")}>
                    {t.has(`reasons.${preview.rejectedReason}`) ? t(`reasons.${preview.rejectedReason}`) : preview.rejectedReason}
                  </Alert>
                ) : null}
                {preview.components.unsupported.length > 0 ? <Alert tone="warning">{t("detail.unsupported")}</Alert> : null}
                <TemplatePreview components={preview.components} values={{ header: preview.components.header?.format === "TEXT" && preview.components.header.example ? [preview.components.header.example] : [], body: preview.components.body.examples }} businessName={preview.channelName} />
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-13">
                  <Detail label={t("detail.variables")} value={fmt.number(preview.variables.header + preview.variables.body + preview.variables.buttons.length)} />
                  <Detail label={t("detail.updated")} value={fmt.relative(preview.updatedAt)} />
                  <Detail label={t("detail.createdBy")} value={preview.createdBy?.name ?? t("detail.createdOutside")} />
                  <Detail label={t("detail.lastSynced")} value={preview.lastSyncedAt ? fmt.relative(preview.lastSyncedAt) : "—"} />
                  <Detail label={t("detail.metaId")} value={<span className="font-mono text-xs">{preview.metaTemplateId}</span>} />
                  <Detail label={t("detail.waba")} value={<span className="font-mono text-xs">{preview.wabaId}</span>} />
                </dl>
                {canManage ? (
                  <Button variant="danger-ghost" size="sm" leftIcon={<Trash2 />} className="self-start" onClick={() => setDeleteTarget(preview)}>
                    {t("actions.delete")}
                  </Button>
                ) : null}
              </SheetBody>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <Dialog open={deleteTarget !== null} onOpenChange={(open) => !open && !remove.isPending && setDeleteTarget(null)}>
        <DialogContent size="sm" closeLabel={tc("close")}>
          {deleteTarget ? (
            <>
              <DialogHeader icon={<Trash2 />}>
                <DialogTitle>{t("delete.title", { name: deleteTarget.name })}</DialogTitle>
                <DialogDescription>{t("delete.description")}</DialogDescription>
              </DialogHeader>
              <DialogBody className="text-13 text-fg-secondary">{t("delete.nameReuse")}</DialogBody>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setDeleteTarget(null)} disabled={remove.isPending}>
                  {tc("cancel")}
                </Button>
                <Button variant="danger" loading={remove.isPending} onClick={confirmDelete}>
                  {t("delete.confirm")}
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-11 font-medium uppercase tracking-wide text-fg-tertiary">{label}</dt>
      <dd className="text-fg">{value}</dd>
    </div>
  );
}

function TemplateRow({ template: tpl, canManage, onOpen, onDelete }: { template: WhatsAppTemplate; canManage: boolean; onOpen: () => void; onDelete: () => void }) {
  const t = useTranslations("channels.templates");
  const fmt = useFormat();
  const header = tpl.components.header;
  const vars = tpl.variables.header + tpl.variables.body + tpl.variables.buttons.length;
  return (
    <li className={cn("group relative flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-hover/50 md:flex-row md:items-start", tpl.status === "REJECTED" && "bg-danger-subtle/20")}>
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 flex-col gap-1.5 text-start focus-visible:outline-none" aria-label={t("actions.preview", { name: tpl.name })}>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="truncate font-mono text-sm font-semibold text-fg">{tpl.name}</span>
          <Badge size="sm" tone="outline">
            {tpl.language}
          </Badge>
          <Badge size="sm" tone={tpl.category === "MARKETING" ? "brand" : "info"}>
            {t(`category.${tpl.category}`)}
          </Badge>
          {header && header.format !== "TEXT" ? (
            <Badge size="sm" tone="neutral">
              {t(`header.formats.${header.format}`)}
            </Badge>
          ) : null}
        </div>
        <p className="line-clamp-2 text-13 text-fg-secondary">
          <TemplateText text={tpl.components.body.text} />
        </p>
        {tpl.rejectedReason ? (
          <p className="flex items-center gap-1.5 text-xs text-danger-text">
            <ShieldAlert className="size-3.5" />
            {t.has(`reasons.${tpl.rejectedReason}`) ? t(`reasons.${tpl.rejectedReason}`) : tpl.rejectedReason}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-tertiary">
          <span className="inline-flex items-center gap-1">
            <Hash className="size-3" />
            {t("list.variables", { count: fmt.number(vars) })}
          </span>
          {tpl.components.buttons.length > 0 ? <span>{t("list.buttons", { count: fmt.number(tpl.components.buttons.length) })}</span> : null}
          <span>{t("list.updated", { time: fmt.relativeShort(tpl.updatedAt) })}</span>
        </div>
      </button>
      <div className="flex items-center gap-3">
        <QualityIndicator quality={tpl.qualityRating} />
        <TemplateStatusBadge status={tpl.status} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton variant="ghost" size="sm" label={t("actions.menu")} icon={<MoreHorizontal />} tooltip={false} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            <DropdownMenuItem onSelect={onOpen} icon={<FileText />}>
              {t("actions.open")}
            </DropdownMenuItem>
            {canManage ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={onDelete} destructive icon={<Trash2 />}>
                  {t("actions.delete")}
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}
