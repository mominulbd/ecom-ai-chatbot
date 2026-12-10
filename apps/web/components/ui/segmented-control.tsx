"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
}

export interface SegmentedControlProps<T extends string> {
  value: T;
  onValueChange: (value: T) => void;
  options: SegmentedOption<T>[];
  size?: "sm" | "md";
  /** Accessible group label. */
  label: string;
  className?: string;
  /** Render inside a dark surface (sidebar). */
  onDark?: boolean;
}

/** Radio-group semantics with arrow-key navigation. */
export function SegmentedControl<T extends string>({ value, onValueChange, options, size = "md", label, className, onDark }: SegmentedControlProps<T>) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  function onKeyDown(e: React.KeyboardEvent, index: number) {
    const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (index + dir + options.length) % options.length;
    const opt = options[next];
    if (opt) {
      onValueChange(opt.value);
      refs.current[next]?.focus();
    }
  }
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-lg p-0.5",
        onDark ? "bg-white/5 ring-1 ring-white/10" : "border border-line bg-muted",
        className,
      )}
    >
      {options.map((opt, i) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onValueChange(opt.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-all focus-visible:shadow-focus focus-visible:outline-none [&_svg]:size-3.5",
              size === "sm" ? "h-6 px-2 text-xs" : "h-7 px-2.5 text-13",
              active
                ? onDark
                  ? "bg-white/15 text-white shadow-sm"
                  : "bg-surface text-fg shadow-sm"
                : onDark
                  ? "text-slate-400 hover:text-white"
                  : "text-fg-secondary hover:text-fg",
            )}
          >
            {opt.icon}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
