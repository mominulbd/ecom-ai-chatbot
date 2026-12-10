"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { useFormat } from "@/hooks/use-format";
import { cn } from "@/lib/utils";
import { Button } from "./button";

function pageWindow(page: number, pageCount: number): (number | "…")[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const out: (number | "…")[] = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(pageCount - 1, page + 1);
  if (start > 2) out.push("…");
  for (let i = start; i <= end; i++) out.push(i);
  if (end < pageCount - 1) out.push("…");
  out.push(pageCount);
  return out;
}

export interface PaginationProps {
  /** 1-based current page. */
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  /** Total rows, for the "Showing 1–20 of 240" summary. */
  total?: number;
  pageSize?: number;
  className?: string;
}

/** Numbered pagination (for page-based lists). */
export function Pagination({ page, pageCount, onPageChange, total, pageSize, className }: PaginationProps) {
  const t = useTranslations("common.pagination");
  const fmt = useFormat();
  if (pageCount <= 1 && total === undefined) return null;
  const from = total !== undefined && pageSize ? Math.min(total, (page - 1) * pageSize + 1) : undefined;
  const to = total !== undefined && pageSize ? Math.min(total, page * pageSize) : undefined;

  return (
    <nav aria-label={t("label")} className={cn("flex flex-col items-center justify-between gap-3 sm:flex-row", className)}>
      {total !== undefined && from !== undefined && to !== undefined ? (
        <p className="text-13 text-fg-tertiary">
          {t("summary", { from: fmt.number(from), to: fmt.number(to), total: fmt.number(total) })}
        </p>
      ) : (
        <span />
      )}
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" onClick={() => onPageChange(page - 1)} disabled={page <= 1} leftIcon={<ChevronLeft className="rtl:rotate-180" />}>
          {t("previous")}
        </Button>
        {pageWindow(page, pageCount).map((p, i) =>
          p === "…" ? (
            <span key={`e${i}`} className="px-1.5 text-fg-tertiary">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              aria-current={p === page ? "page" : undefined}
              className={cn(
                "flex size-8 items-center justify-center rounded-md text-13 font-medium tabular transition-colors focus-visible:shadow-focus focus-visible:outline-none",
                p === page ? "bg-brand text-white shadow-xs" : "text-fg-secondary hover:bg-hover hover:text-fg",
              )}
            >
              {fmt.digits(p)}
            </button>
          ),
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pageCount}
          rightIcon={<ChevronRight className="rtl:rotate-180" />}
        >
          {t("next")}
        </Button>
      </div>
    </nav>
  );
}

export interface CursorPaginationProps {
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  loading?: boolean;
  summary?: React.ReactNode;
  className?: string;
}

/** Previous/next pagination for cursor-based API lists (`?cursor=&limit=`). */
export function CursorPagination({ hasPrevious, hasNext, onPrevious, onNext, loading, summary, className }: CursorPaginationProps) {
  const t = useTranslations("common.pagination");
  if (!hasPrevious && !hasNext && !summary) return null;
  return (
    <nav aria-label={t("label")} className={cn("flex items-center justify-between gap-3", className)}>
      <p className="text-13 text-fg-tertiary">{summary}</p>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" onClick={onPrevious} disabled={!hasPrevious || loading} leftIcon={<ChevronLeft className="rtl:rotate-180" />}>
          {t("previous")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={onNext}
          disabled={!hasNext}
          loading={loading}
          rightIcon={<ChevronRight className="rtl:rotate-180" />}
        >
          {t("next")}
        </Button>
      </div>
    </nav>
  );
}
