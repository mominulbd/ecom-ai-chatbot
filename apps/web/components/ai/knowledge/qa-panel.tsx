"use client";

import type { KnowledgeItem, KnowledgeItemPage } from "@ecom/contracts";
import { keepPreviousData } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Loader2, MessageCircleQuestion, MoreHorizontal, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { IconButton } from "@/components/ui/icon-button";
import { CursorPagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { useToastError } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { useApiMutation, useApiQuery, useInvalidate } from "@/lib/query";
import { useSession } from "@/lib/session";
import { ConfirmDialog } from "../shared/confirm-dialog";
import { QaEditorSheet, type QaDraft } from "./qa-editor-sheet";

const PAGE_SIZE = 25;
const STARTERS = ["delivery", "payment", "return", "size", "location", "time"] as const;

function EmbeddingBadge({ item }: { item: KnowledgeItem }) {
  const t = useTranslations("knowledge.qa.status");
  if (!item.isActive) return <Badge tone="neutral">{t("inactive")}</Badge>;
  if (item.embeddingStatus === "ready")
    return (
      <Badge tone="success" icon={<CheckCircle2 />}>
        {t("ready")}
      </Badge>
    );
  if (item.embeddingStatus === "failed")
    return (
      <Badge tone="danger" icon={<AlertTriangle />}>
        {t("failed")}
      </Badge>
    );
  return (
    <Badge tone="ai" icon={<Loader2 className="animate-spin" />}>
      {t("pending")}
    </Badge>
  );
}

function RowsSkeleton() {
  return (
    <div className="flex flex-col divide-y divide-line-subtle">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-4">
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-4/5" />
          </div>
          <Skeleton className="h-6 w-20 rounded-full" />
          <Skeleton className="h-5 w-9 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function QaPanel({ onCountChange }: { onCountChange?: (page: KnowledgeItemPage | undefined) => void }) {
  const t = useTranslations("knowledge.qa");
  const tc = useTranslations("common.actions");
  const fmt = useFormat();
  const { can } = useSession();
  const canEdit = can("owner", "admin");
  const invalidate = useInvalidate();
  const toastError = useToastError();

  const [search, setSearch] = React.useState("");
  const [cursors, setCursors] = React.useState<Array<string | undefined>>([undefined]);
  const cursor = cursors[cursors.length - 1];

  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<KnowledgeItem | null>(null);
  const [initial, setInitial] = React.useState<Partial<QaDraft> | undefined>(undefined);
  const [deleting, setDeleting] = React.useState<KnowledgeItem | null>(null);

  const query = useApiQuery(
    "listKnowledgeItems",
    { query: { q: search || undefined, cursor, limit: PAGE_SIZE } },
    {
      placeholderData: keepPreviousData,
      refetchInterval: (q) => (q.state.data?.items.some((i) => i.isActive && i.embeddingStatus === "pending") ? 4000 : false),
    },
  );

  React.useEffect(() => {
    if (!search && cursors.length === 1) onCountChange?.(query.data);
  }, [query.data, search, cursors.length, onCountChange]);

  const toggle = useApiMutation("updateKnowledgeItem", {
    onSuccess: (item) => {
      void invalidate("listKnowledgeItems");
      toast.success(item.isActive ? t("activated") : t("deactivated"));
    },
    onError: (e) => toastError(t("updateFailed"), e),
  });
  const retry = useApiMutation("updateKnowledgeItem", {
    onSuccess: () => {
      void invalidate("listKnowledgeItems");
      toast.success(t("retryQueued"));
    },
    onError: (e) => toastError(t("updateFailed"), e),
  });
  const remove = useApiMutation("deleteKnowledgeItem", {
    onSuccess: () => {
      void invalidate("listKnowledgeItems");
      setDeleting(null);
      toast.success(t("deleted"));
    },
    onError: (e) => toastError(t("deleteFailed"), e),
  });

  function openCreate(prefill?: Partial<QaDraft>) {
    setEditing(null);
    setInitial(prefill);
    setEditorOpen(true);
  }
  function openEdit(item: KnowledgeItem) {
    setEditing(item);
    setInitial(undefined);
    setEditorOpen(true);
  }

  const items = query.data?.items ?? [];
  const noData = !query.isPending && !query.error && items.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchInput
          placeholder={t("searchPlaceholder")}
          onDebouncedChange={(v) => {
            setSearch(v.trim());
            setCursors([undefined]);
          }}
          containerClassName="sm:max-w-sm w-full"
          shortcut="/"
        />
        {canEdit ? (
          <Button leftIcon={<Plus />} onClick={() => openCreate()}>
            {t("add")}
          </Button>
        ) : null}
      </div>

      <Card className="overflow-hidden">
        {query.error ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
        ) : query.isPending ? (
          <RowsSkeleton />
        ) : noData && search ? (
          <EmptyState size="sm" tone="neutral" icon={<MessageCircleQuestion />} title={t("noResults")} description={t("noResultsHint")} />
        ) : noData ? (
          <EmptyState
            tone="ai"
            icon={<MessageCircleQuestion />}
            title={t("emptyTitle")}
            description={t("emptyDescription")}
            actions={
              canEdit ? (
                <Button leftIcon={<Plus />} onClick={() => openCreate()}>
                  {t("addFirst")}
                </Button>
              ) : undefined
            }
            footer={
              canEdit ? (
                <div className="flex max-w-2xl flex-col items-center gap-2">
                  <span className="text-xs font-medium text-fg-tertiary">{t("startersTitle")}</span>
                  <div className="flex flex-wrap justify-center gap-2">
                    {STARTERS.map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => openCreate({ question: t(`starters.${k}.question`), tags: [t(`starters.${k}.tag`)] })}
                        className="rounded-full border border-line bg-surface px-3 py-1.5 text-13 text-fg-secondary shadow-xs transition-colors hover:border-ai/40 hover:bg-ai-subtle hover:text-ai-text focus-visible:shadow-focus focus-visible:outline-none"
                      >
                        {t(`starters.${k}.question`)}
                      </button>
                    ))}
                  </div>
                </div>
              ) : undefined
            }
          />
        ) : (
          <TableContainer className="border-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[55%]">{t("columns.qa")}</TableHead>
                  <TableHead>{t("columns.tags")}</TableHead>
                  <TableHead>{t("columns.status")}</TableHead>
                  <TableHead align="center">{t("columns.active")}</TableHead>
                  <TableHead align="end">
                    <span className="sr-only">{t("columns.actions")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className={query.isPlaceholderData ? "opacity-60 transition-opacity" : undefined}>
                {items.map((item) => (
                  <TableRow key={item.id} interactive={canEdit} onClick={() => canEdit && openEdit(item)}>
                    <TableCell className="max-w-0">
                      <div className="flex flex-col gap-1">
                        <span className="line-clamp-2 font-medium text-fg">{item.question}</span>
                        <span className="line-clamp-2 text-13 text-fg-secondary">{item.answer}</span>
                        <span className="text-11 text-fg-tertiary">{t("updated", { when: fmt.relative(item.updatedAt) })}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex max-w-[220px] flex-wrap gap-1">
                        {item.tags.length ? (
                          item.tags.slice(0, 4).map((tag) => (
                            <Badge key={tag} size="sm" tone="outline">
                              {tag}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-13 text-fg-tertiary">—</span>
                        )}
                        {item.tags.length > 4 ? (
                          <Badge size="sm" tone="neutral">
                            +{fmt.number(item.tags.length - 4)}
                          </Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <EmbeddingBadge item={item} />
                    </TableCell>
                    <TableCell align="center" onClick={(e) => e.stopPropagation()}>
                      <Switch
                        size="sm"
                        tone="ai"
                        checked={item.isActive}
                        disabled={!canEdit || (toggle.isPending && toggle.variables?.params.itemId === item.id)}
                        onCheckedChange={(v) => toggle.mutate({ params: { itemId: item.id }, body: { isActive: v } })}
                        aria-label={t("columns.active")}
                      />
                    </TableCell>
                    <TableCell align="end" onClick={(e) => e.stopPropagation()}>
                      {canEdit ? (
                        <div className="flex items-center justify-end gap-1">
                          {item.isActive && item.embeddingStatus === "failed" ? (
                            <Tooltip content={t("retry")}>
                              <IconButton
                                size="sm"
                                label={t("retry")}
                                tooltip={false}
                                icon={<RefreshCw />}
                                loading={retry.isPending && retry.variables?.params.itemId === item.id}
                                onClick={() => retry.mutate({ params: { itemId: item.id }, body: { isActive: true } })}
                              />
                            </Tooltip>
                          ) : null}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <IconButton size="sm" label={t("columns.actions")} icon={<MoreHorizontal />} />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem icon={<Pencil className="size-4" />} onSelect={() => openEdit(item)}>
                                {tc("edit")}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem destructive icon={<Trash2 className="size-4" />} onSelect={() => setDeleting(item)}>
                                {tc("delete")}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      {items.length > 0 ? (
        <CursorPagination
          hasPrevious={cursors.length > 1}
          hasNext={Boolean(query.data?.nextCursor)}
          loading={query.isFetching && query.isPlaceholderData}
          onPrevious={() => setCursors((c) => (c.length > 1 ? c.slice(0, -1) : c))}
          onNext={() => {
            const next = query.data?.nextCursor;
            if (next) setCursors((c) => [...c, next]);
          }}
          summary={t("pageSummary", { page: fmt.number(cursors.length), count: fmt.number(items.length) })}
        />
      ) : null}

      <QaEditorSheet open={editorOpen} onOpenChange={setEditorOpen} item={editing} initial={initial} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("deleteTitle")}
        description={t("deleteDescription")}
        confirmLabel={tc("delete")}
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate({ params: { itemId: deleting.id } })}
      >
        {deleting ? <p className="rounded-lg bg-subtle px-3 py-2 text-13 font-medium">{deleting.question}</p> : null}
      </ConfirmDialog>
    </div>
  );
}
