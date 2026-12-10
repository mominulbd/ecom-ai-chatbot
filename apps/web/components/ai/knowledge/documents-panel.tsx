"use client";

import type { KnowledgeDocument } from "@ecom/contracts";
import { AlertTriangle, CheckCircle2, Clock, FileText, Layers, Loader2, RefreshCw, ScanText, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { FileDrop } from "@/components/ui/file-drop";
import { IconButton } from "@/components/ui/icon-button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useErrorMessage, useToastError } from "@/hooks/use-api-error";
import { useFormat, type Formatter } from "@/hooks/use-format";
import { useApiMutation, useApiQuery, useInvalidate, useSetApiData } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "../shared/confirm-dialog";
import { KNOWLEDGE_MAX_DOCUMENTS, KNOWLEDGE_PDF_MAX_BYTES, formatBytes, uploadKnowledgePdf } from "./upload";

const STEPS = ["uploaded", "processing", "ready"] as const;

function StatusBadge({ doc }: { doc: KnowledgeDocument }) {
  const t = useTranslations("knowledge.documents.status");
  switch (doc.status) {
    case "ready":
      return (
        <Badge tone="success" icon={<CheckCircle2 />}>
          {t("ready")}
        </Badge>
      );
    case "failed":
      return (
        <Badge tone="danger" icon={<AlertTriangle />}>
          {t("failed")}
        </Badge>
      );
    case "processing":
      return (
        <Badge tone="ai" icon={<Loader2 className="animate-spin" />}>
          {t("processing")}
        </Badge>
      );
    default:
      return (
        <Badge tone="info" icon={<Clock />}>
          {t("uploaded")}
        </Badge>
      );
  }
}

/** Three-dot pipeline: uploaded → reading → ready (failed turns the current step red). */
function Pipeline({ status }: { status: KnowledgeDocument["status"] }) {
  const t = useTranslations("knowledge.documents.steps");
  const current = status === "failed" ? 1 : STEPS.indexOf(status);
  return (
    <ol className="flex items-center gap-1.5" aria-label={t("label")}>
      {STEPS.map((s, i) => {
        const done = status === "ready" || i < current;
        const active = i === current && status !== "ready";
        const failed = status === "failed" && i === current;
        return (
          <li key={s} className="flex items-center gap-1.5">
            <span
              className={cn(
                "flex h-5 items-center rounded-full px-2 text-11 font-medium",
                failed ? "bg-danger-subtle text-danger-text" : done ? "bg-success-subtle text-success-text" : active ? "bg-ai-subtle text-ai-text" : "bg-muted text-fg-tertiary",
              )}
            >
              {t(s)}
            </span>
            {i < STEPS.length - 1 ? <span className={cn("h-px w-3", done ? "bg-success" : "bg-line-strong")} aria-hidden /> : null}
          </li>
        );
      })}
    </ol>
  );
}

function docMeta(doc: KnowledgeDocument, fmt: Formatter, t: ReturnType<typeof useTranslations>) {
  const size = formatBytes(doc.sizeBytes, fmt.number);
  const parts = [t(`units.${size.unit}`, { value: size.value })];
  if (doc.pageCount !== null) parts.push(t("pages", { count: doc.pageCount, n: fmt.number(doc.pageCount) }));
  if (doc.status === "ready") parts.push(t("chunks", { count: doc.chunkCount, n: fmt.number(doc.chunkCount) }));
  return parts.join(" · ");
}

export function DocumentsPanel({ onDocs }: { onDocs?: (docs: KnowledgeDocument[] | undefined) => void }) {
  const t = useTranslations("knowledge.documents");
  const tc = useTranslations("common.actions");
  const fmt = useFormat();
  const { can } = useSession();
  const canEdit = can("owner", "admin");
  const invalidate = useInvalidate();
  const setData = useSetApiData();
  const toastError = useToastError();
  const errorMessage = useErrorMessage();

  const query = useApiQuery("listKnowledgeDocuments", undefined, {
    refetchInterval: (q) => (q.state.data?.items.some((d) => d.status === "uploaded" || d.status === "processing") ? 3000 : false),
  });
  React.useEffect(() => onDocs?.(query.data?.items), [query.data, onDocs]);

  const [upload, setUpload] = React.useState<{ name: string; progress: number; index: number; total: number } | null>(null);
  const [deleting, setDeleting] = React.useState<KnowledgeDocument | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  React.useEffect(() => () => abortRef.current?.abort(), []);

  const reprocess = useApiMutation("reprocessKnowledgeDocument", {
    onSuccess: () => {
      void invalidate("listKnowledgeDocuments");
      toast.success(t("reprocessQueued"));
    },
    onError: (e) => toastError(t("reprocessFailed"), e),
  });
  const remove = useApiMutation("deleteKnowledgeDocument", {
    onSuccess: (_r, vars) => {
      setData("listKnowledgeDocuments", undefined, (old) => (old ? { items: old.items.filter((d) => d.id !== vars.params.documentId) } : old));
      void invalidate("listKnowledgeDocuments");
      setDeleting(null);
      toast.success(t("deleted"));
    },
    onError: (e) => toastError(t("deleteFailed"), e),
  });

  const docs = query.data?.items ?? [];
  const atLimit = docs.length >= KNOWLEDGE_MAX_DOCUMENTS;

  async function handleFiles(files: File[]) {
    const room = KNOWLEDGE_MAX_DOCUMENTS - docs.length;
    const batch = files.slice(0, Math.max(0, room));
    if (batch.length < files.length) toast.warning(t("limitReached", { max: fmt.number(KNOWLEDGE_MAX_DOCUMENTS) }));
    const controller = new AbortController();
    abortRef.current = controller;
    let ok = 0;
    for (const [i, file] of batch.entries()) {
      setUpload({ name: file.name, progress: 0, index: i + 1, total: batch.length });
      try {
        const doc = await uploadKnowledgePdf(file, {
          signal: controller.signal,
          onProgress: (p) => setUpload((u) => (u ? { ...u, progress: p } : u)),
        });
        ok += 1;
        setData("listKnowledgeDocuments", undefined, (old) => ({ items: [doc, ...(old?.items ?? []).filter((d) => d.id !== doc.id)] }));
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") break;
        toast.error(t("uploadFailed", { name: file.name }), { description: errorMessage(err) });
      }
    }
    setUpload(null);
    abortRef.current = null;
    if (ok > 0) {
      toast.success(t("uploaded", { count: ok, n: fmt.number(ok) }));
      void invalidate("listKnowledgeDocuments");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {canEdit ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          <FileDrop
            accept=".pdf,application/pdf"
            multiple
            maxSize={KNOWLEDGE_PDF_MAX_BYTES}
            disabled={atLimit}
            onFiles={(files) => void handleFiles(files)}
            onReject={(msg) => toast.error(msg)}
            progress={upload?.progress}
            title={upload ? t("uploading", { name: upload.name, index: fmt.number(upload.index), total: fmt.number(upload.total) }) : t("dropTitle")}
            hint={atLimit ? t("limitReached", { max: fmt.number(KNOWLEDGE_MAX_DOCUMENTS) }) : t("dropHint", { max: fmt.number(20) })}
          />
          <div className="flex flex-col gap-2.5 rounded-xl border border-line bg-surface p-4 text-13 text-fg-secondary">
            <p className="flex items-center gap-2 font-medium text-fg">
              <ScanText className="size-4 text-ai" />
              {t("guideTitle")}
            </p>
            <ul className="flex list-disc flex-col gap-1.5 ps-4">
              <li>{t("guide1")}</li>
              <li>{t("guide2")}</li>
              <li>{t("guide3")}</li>
            </ul>
          </div>
        </div>
      ) : null}

      <Card className="overflow-hidden">
        {query.error ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
        ) : query.isPending ? (
          <div className="flex flex-col divide-y divide-line-subtle">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4">
                <Skeleton shape="block" className="size-10 rounded-lg" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-6 w-24 rounded-full" />
              </div>
            ))}
          </div>
        ) : docs.length === 0 ? (
          <EmptyState size="sm" tone="ai" icon={<FileText />} title={t("emptyTitle")} description={t("emptyDescription")} />
        ) : (
          <ul className="flex flex-col divide-y divide-line-subtle">
            {docs.map((doc) => (
              <li key={doc.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-lg",
                      doc.status === "failed" ? "bg-danger-subtle text-danger-text" : "bg-ai-subtle text-ai-text",
                    )}
                  >
                    <FileText className="size-5" />
                  </span>
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold">{doc.title}</span>
                      <StatusBadge doc={doc} />
                    </div>
                    <span className="truncate text-xs text-fg-tertiary">
                      <span className="font-mono">{doc.fileName}</span> · {docMeta(doc, fmt, t)} · {fmt.relative(doc.createdAt)}
                    </span>
                    {doc.status === "failed" ? (
                      <p className="text-13 text-danger-text">{t.has(`errors.${doc.error ?? ""}`) && doc.error ? t(`errors.${doc.error}`) : t("errors.generic")}</p>
                    ) : doc.status !== "ready" ? (
                      <Pipeline status={doc.status} />
                    ) : (
                      <span className="flex items-center gap-1.5 text-xs text-success-text">
                        <Layers className="size-3.5" />
                        {t("readyHint")}
                      </span>
                    )}
                  </div>
                </div>
                {canEdit ? (
                  <div className="flex shrink-0 items-center gap-1 self-end sm:self-center">
                    {doc.status === "failed" || doc.status === "ready" ? (
                      <IconButton
                        size="sm"
                        label={t("reprocess")}
                        icon={<RefreshCw />}
                        loading={reprocess.isPending && reprocess.variables?.params.documentId === doc.id}
                        onClick={() => reprocess.mutate({ params: { documentId: doc.id } })}
                      />
                    ) : null}
                    <IconButton size="sm" variant="danger" label={tc("delete")} icon={<Trash2 />} onClick={() => setDeleting(doc)} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {docs.length > 0 ? (
        <p className="text-xs text-fg-tertiary">{t("countSummary", { n: fmt.number(docs.length), max: fmt.number(KNOWLEDGE_MAX_DOCUMENTS) })}</p>
      ) : null}
      {docs.some((d) => d.status === "failed") ? <Alert tone="warning">{t("failedHint")}</Alert> : null}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("deleteTitle")}
        description={t("deleteDescription")}
        confirmLabel={tc("delete")}
        pending={remove.isPending}
        onConfirm={() => deleting && remove.mutate({ params: { documentId: deleting.id } })}
      >
        {deleting ? <p className="rounded-lg bg-subtle px-3 py-2 text-13 font-medium">{deleting.title}</p> : null}
      </ConfirmDialog>
    </div>
  );
}
