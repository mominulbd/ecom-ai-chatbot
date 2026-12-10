"use client";

import { X } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

export interface ChipsInputProps {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  max?: number;
  maxLength?: number;
  id?: string;
  invalid?: boolean;
  removeLabel: (value: string) => string;
  "aria-describedby"?: string;
}

/** Free-text chips: Enter or comma adds, Backspace on empty input removes the last chip. Case-insensitive dedupe. */
export function ChipsInput({ values, onChange, placeholder, max = 50, maxLength = 40, id, invalid, removeLabel, ...aria }: ChipsInputProps) {
  const [draft, setDraft] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);

  const add = (raw: string) => {
    const parts = raw
      .split(/[,،\n]/)
      .map((p) => p.trim().slice(0, maxLength))
      .filter(Boolean);
    if (!parts.length) return;
    const next = [...values];
    for (const p of parts) {
      if (next.length >= max) break;
      if (!next.some((v) => v.toLowerCase() === p.toLowerCase())) next.push(p);
    }
    onChange(next);
    setDraft("");
  };

  return (
    <div
      className={cn(
        "flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-md border border-control bg-surface px-2 py-1.5 transition-[border-color,box-shadow]",
        "focus-within:border-focus focus-within:shadow-focus hover:border-control-hover",
        invalid && "border-danger",
      )}
      onClick={() => inputRef.current?.focus()}
    >
      {values.map((v) => (
        <span key={v} className="inline-flex h-6 items-center gap-1 rounded-md border border-line bg-subtle ps-2 pe-1 text-13 text-fg">
          {v}
          <button
            type="button"
            aria-label={removeLabel(v)}
            className="rounded-sm p-0.5 text-fg-tertiary hover:bg-hover hover:text-fg"
            onClick={(e) => {
              e.stopPropagation();
              onChange(values.filter((x) => x !== v));
            }}
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        id={id}
        aria-describedby={aria["aria-describedby"]}
        aria-invalid={invalid || undefined}
        value={draft}
        placeholder={values.length ? undefined : placeholder}
        className="h-6 min-w-24 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-fg-tertiary"
        onChange={(e) => {
          const v = e.target.value;
          if (/[,،\n]/.test(v)) add(v);
          else setDraft(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(draft);
          } else if (e.key === "Backspace" && !draft && values.length) {
            onChange(values.slice(0, -1));
          }
        }}
        onBlur={() => add(draft)}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text");
          if (/[,،\n]/.test(text)) {
            e.preventDefault();
            add(text);
          }
        }}
      />
    </div>
  );
}
