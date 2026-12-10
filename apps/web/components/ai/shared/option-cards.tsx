"use client";

import { Check } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

export interface OptionCardItem<T extends string> {
  value: T;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Example line shown in a quote block (e.g. a sample reply in this tone). */
  example?: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
}

export interface OptionCardsProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: OptionCardItem<T>[];
  /** Accessible group label. */
  label: string;
  columns?: 2 | 3 | 4;
  /** Violet selection for AI-only settings. */
  tone?: "brand" | "ai";
  disabled?: boolean;
  className?: string;
}

const cols = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 xl:grid-cols-4" } as const;

/** Radio group rendered as rich, selectable cards (arrow keys move the selection). */
export function OptionCards<T extends string>({ value, onChange, options, label, columns = 2, tone = "brand", disabled, className }: OptionCardsProps<T>) {
  const refs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const enabled = options.filter((o) => !o.disabled && !disabled);

  function move(delta: number) {
    const idx = enabled.findIndex((o) => o.value === value);
    const next = enabled[(idx + delta + enabled.length) % enabled.length];
    if (!next) return;
    onChange(next.value);
    refs.current[options.indexOf(next)]?.focus();
  }

  return (
    <div role="radiogroup" aria-label={label} className={cn("grid grid-cols-1 gap-3", cols[columns], className)}>
      {options.map((o, i) => {
        const selected = o.value === value;
        const isDisabled = disabled || o.disabled;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={isDisabled}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                e.preventDefault();
                move(1);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                e.preventDefault();
                move(-1);
              }
            }}
            className={cn(
              "group relative flex h-full flex-col gap-2 rounded-xl border bg-surface p-4 text-start transition-[border-color,box-shadow,background-color]",
              "focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-55",
              selected
                ? tone === "ai"
                  ? "border-ai bg-[linear-gradient(135deg,var(--brand-accent-subtle),var(--bg-surface)_70%)] shadow-sm"
                  : "border-brand bg-[linear-gradient(135deg,var(--brand-primary-subtle),var(--bg-surface)_70%)] shadow-sm"
                : "border-line hover:border-line-hover hover:bg-hover/40",
            )}
          >
            <div className="flex items-start gap-3">
              {o.icon ? (
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-lg [&_svg]:size-[18px]",
                    selected ? (tone === "ai" ? "bg-ai text-white" : "bg-brand text-fg-on-brand") : "bg-muted text-fg-secondary",
                  )}
                >
                  {o.icon}
                </span>
              ) : null}
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg">
                  {o.title}
                  {o.badge}
                </span>
                {o.description ? <span className="text-13 text-fg-secondary">{o.description}</span> : null}
              </span>
              <span
                aria-hidden
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                  selected ? (tone === "ai" ? "border-ai bg-ai text-white" : "border-brand bg-brand text-white") : "border-line-strong",
                )}
              >
                {selected ? <Check className="size-3" strokeWidth={3} /> : null}
              </span>
            </div>
            {o.example ? (
              <span className="mt-auto rounded-lg border border-line-subtle bg-subtle px-3 py-2 text-13 leading-relaxed text-fg-secondary">{o.example}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
