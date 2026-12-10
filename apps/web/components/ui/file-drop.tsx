"use client";

import { FileUp, UploadCloud } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { useFormat } from "@/hooks/use-format";
import { cn } from "@/lib/utils";
import { Progress } from "./progress";

export interface FileDropProps {
  /** MIME types / extensions, e.g. ".csv,text/csv" or "image/*". */
  accept?: string;
  multiple?: boolean;
  /** Max size per file in bytes. */
  maxSize?: number;
  onFiles: (files: File[]) => void;
  /** Called with a translated message when a file is rejected. */
  onReject?: (message: string, file: File) => void;
  title?: React.ReactNode;
  hint?: React.ReactNode;
  /** 0–100 while uploading; undefined when idle. */
  progress?: number;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
}

function matchesAccept(file: File, accept?: string): boolean {
  if (!accept) return true;
  const rules = accept.split(",").map((r) => r.trim().toLowerCase()).filter(Boolean);
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return rules.some((rule) => {
    if (rule.startsWith(".")) return name.endsWith(rule);
    if (rule.endsWith("/*")) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}

export function FileDrop({ accept, multiple, maxSize, onFiles, onReject, title, hint, progress, disabled, compact, className }: FileDropProps) {
  const t = useTranslations("common.fileDrop");
  const fmt = useFormat();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = React.useState(false);
  const uploading = progress !== undefined;

  function handle(list: FileList | null) {
    if (!list || disabled || uploading) return;
    const accepted: File[] = [];
    for (const file of Array.from(list)) {
      if (!matchesAccept(file, accept)) {
        onReject?.(t("invalidType", { name: file.name }), file);
        continue;
      }
      if (maxSize && file.size > maxSize) {
        onReject?.(t("tooLarge", { name: file.name, max: fmt.number(Math.round(maxSize / 1024 / 1024)) }), file);
        continue;
      }
      accepted.push(file);
      if (!multiple) break;
    }
    if (accepted.length) onFiles(accepted);
  }

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || uploading || undefined}
      onClick={() => !uploading && inputRef.current?.click()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handle(e.dataTransfer.files);
      }}
      className={cn(
        "group relative flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-line bg-subtle text-center transition-colors",
        "focus-visible:border-focus focus-visible:shadow-focus focus-visible:outline-none",
        compact ? "px-4 py-5" : "px-6 py-10",
        !disabled && !uploading && "hover:border-brand/50 hover:bg-brand-subtle/40",
        dragging && "border-brand bg-brand-subtle",
        disabled && "cursor-not-allowed opacity-60",
        className,
      )}
    >
      <input
        ref={inputRef}
        type="file"
        className="sr-only"
        tabIndex={-1}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(e) => {
          handle(e.target.files);
          e.target.value = "";
        }}
      />
      <div
        className={cn(
          "flex size-12 items-center justify-center rounded-xl border border-line bg-surface text-brand-text shadow-xs transition-transform",
          dragging && "scale-110",
        )}
      >
        {dragging ? <FileUp className="size-5" /> : <UploadCloud className="size-5" />}
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-fg">
          {uploading ? t("uploading") : dragging ? t("dropNow") : (title ?? t("title"))}{" "}
          {!uploading && !dragging ? <span className="text-fg-link">{t("browse")}</span> : null}
        </p>
        {hint ? <p className="text-xs text-fg-tertiary">{hint}</p> : null}
      </div>
      {uploading ? <Progress value={progress} className="w-full max-w-xs" valueLabel={fmt.percent(Math.round(progress))} /> : null}
    </div>
  );
}
