"use client";

import { CircleDot, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Warns before leaving the page (tab close / reload) while there are unsaved changes. */
export function useUnsavedChangesGuard(dirty: boolean) {
  React.useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
}

export interface SaveBarProps {
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
  /** Disable save (e.g. validation errors) with an explanation. */
  invalidMessage?: string | null;
  readOnly?: boolean;
  readOnlyMessage?: string;
}

/**
 * Floating "unsaved changes" bar pinned to the bottom of the content area.
 * Stays hidden while the form is clean so pages don't carry a dead footer.
 */
export function SaveBar({ dirty, saving, onSave, onDiscard, invalidMessage, readOnly, readOnlyMessage }: SaveBarProps) {
  const t = useTranslations("ai.common.saveBar");
  const tc = useTranslations("common.actions");
  const visible = dirty && !readOnly;

  React.useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!saving && !invalidMessage) onSave();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, saving, invalidMessage, onSave]);

  if (readOnly && readOnlyMessage) {
    return (
      <div className="sticky bottom-4 z-20 mx-auto mt-6 w-fit rounded-full border border-line bg-surface-raised px-4 py-2 text-13 text-fg-secondary shadow-md">
        {readOnlyMessage}
      </div>
    );
  }

  return (
    <div
      aria-hidden={!visible}
      className={cn(
        "pointer-events-none sticky bottom-4 z-20 mt-6 flex justify-center transition-all duration-200",
        visible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0",
      )}
    >
      <div
        role="region"
        aria-label={t("label")}
        className={cn(
          "flex w-full max-w-2xl flex-col gap-3 rounded-2xl border border-line bg-inverse px-4 py-3 text-fg-inverse shadow-lg sm:flex-row sm:items-center sm:justify-between",
          visible && "pointer-events-auto",
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <CircleDot className="size-4 shrink-0 text-warning" aria-hidden />
          <div className="flex min-w-0 flex-col">
            <span className="text-sm font-medium">{t("unsaved")}</span>
            {invalidMessage ? <span className="truncate text-xs opacity-80">{invalidMessage}</span> : <span className="text-xs opacity-70">{t("hint")}</span>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="text-fg-inverse/80 hover:bg-white/10 hover:text-fg-inverse"
            onClick={onDiscard}
            disabled={saving}
            leftIcon={<RotateCcw />}
            tabIndex={visible ? 0 : -1}
          >
            {t("discard")}
          </Button>
          <Button size="sm" onClick={onSave} loading={saving} disabled={Boolean(invalidMessage)} tabIndex={visible ? 0 : -1}>
            {saving ? tc("saving") : tc("save")}
          </Button>
        </div>
      </div>
    </div>
  );
}
