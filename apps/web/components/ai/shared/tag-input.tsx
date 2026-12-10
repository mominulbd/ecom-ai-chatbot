"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { cn } from "@/lib/utils";

export interface TagInputProps {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  /** Max number of tags. */
  max?: number;
  /** Max characters per tag. */
  maxLength?: number;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
  "aria-describedby"?: string;
  /** Visual tone of the chips. */
  tone?: "neutral" | "ai" | "danger";
  className?: string;
}

const chipTone = {
  neutral: "border-line bg-muted text-fg",
  ai: "border-ai/20 bg-ai-subtle text-ai-text",
  danger: "border-danger/20 bg-danger-subtle text-danger-text",
} as const;

/** Chip input: Enter, comma, Bangla dari (।) or paste adds; Backspace on empty removes the last chip. */
export function TagInput({
  value,
  onChange,
  placeholder,
  max = 30,
  maxLength = 60,
  disabled,
  invalid,
  id,
  tone = "neutral",
  className,
  ...aria
}: TagInputProps) {
  const t = useTranslations("ai.common.tagInput");
  const [draft, setDraft] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const full = value.length >= max;

  function add(raw: string) {
    const parts = raw
      .split(/[,\n।]/)
      .map((p) => p.trim().replace(/\s+/g, " ").slice(0, maxLength))
      .filter(Boolean);
    if (!parts.length) return;
    const next = [...value];
    for (const p of parts) {
      if (next.length >= max) break;
      if (next.some((v) => v.toLocaleLowerCase() === p.toLocaleLowerCase())) continue;
      next.push(p);
    }
    if (next.length !== value.length) onChange(next);
  }

  function removeAt(i: number) {
    onChange(value.filter((_, idx) => idx !== i));
  }

  return (
    <div
      className={cn(
        "flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-md border border-control bg-surface px-2 py-1.5 text-sm transition-[border-color,box-shadow]",
        "focus-within:border-focus focus-within:shadow-focus",
        invalid && "border-danger focus-within:shadow-focus-danger",
        disabled && "cursor-not-allowed opacity-60",
        className,
      )}
      onClick={() => inputRef.current?.focus()}
    >
      {value.map((tag, i) => (
        <span key={`${tag}-${i}`} className={cn("inline-flex h-6 max-w-full items-center gap-1 rounded-md border ps-2 pe-1 text-13", chipTone[tone])}>
          <span className="truncate">{tag}</span>
          {disabled ? null : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                removeAt(i);
              }}
              className="flex size-4 items-center justify-center rounded-sm opacity-70 hover:bg-hover hover:opacity-100 focus-visible:shadow-focus focus-visible:outline-none"
              aria-label={t("remove", { tag })}
            >
              <X className="size-3" />
            </button>
          )}
        </span>
      ))}
      <input
        ref={inputRef}
        id={id}
        {...aria}
        aria-invalid={invalid || undefined}
        disabled={disabled || full}
        value={draft}
        maxLength={maxLength}
        placeholder={full ? t("full", { max }) : value.length ? t("addMore") : placeholder}
        onChange={(e) => {
          const v = e.target.value;
          if (/[,\n।]/.test(v)) {
            add(v);
            setDraft("");
          } else {
            setDraft(v);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(draft);
            setDraft("");
          } else if (e.key === "Backspace" && !draft && value.length) {
            removeAt(value.length - 1);
          }
        }}
        onBlur={() => {
          if (draft.trim()) {
            add(draft);
            setDraft("");
          }
        }}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text");
          if (/[,\n।]/.test(text)) {
            e.preventDefault();
            add(text);
          }
        }}
        className="h-7 min-w-[8rem] flex-1 bg-transparent px-1 text-sm text-fg outline-none placeholder:text-fg-tertiary disabled:cursor-not-allowed"
      />
    </div>
  );
}
