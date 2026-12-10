"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { controlBase } from "./input";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
  /** Grow with content up to `maxRows`. */
  autoResize?: boolean;
  maxRows?: number;
  /** Show "n / max" counter when maxLength is set. */
  showCount?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, invalid, autoResize, maxRows = 10, showCount, maxLength, onChange, rows = 3, ...props },
  forwardedRef,
) {
  const innerRef = React.useRef<HTMLTextAreaElement | null>(null);
  const [count, setCount] = React.useState(() => String(props.value ?? props.defaultValue ?? "").length);

  const resize = React.useCallback(() => {
    const el = innerRef.current;
    if (!el || !autoResize) return;
    el.style.height = "auto";
    const lineHeight = Number.parseFloat(getComputedStyle(el).lineHeight) || 20;
    const max = lineHeight * maxRows + 16;
    el.style.height = `${Math.min(el.scrollHeight, max)}px`;
    el.style.overflowY = el.scrollHeight > max ? "auto" : "hidden";
  }, [autoResize, maxRows]);

  React.useLayoutEffect(() => {
    resize();
    if (props.value !== undefined) setCount(String(props.value).length);
  }, [props.value, resize]);

  return (
    <div className="relative">
      <textarea
        ref={(node) => {
          innerRef.current = node;
          if (typeof forwardedRef === "function") forwardedRef(node);
          else if (forwardedRef) forwardedRef.current = node;
        }}
        rows={rows}
        maxLength={maxLength}
        aria-invalid={invalid || props["aria-invalid"] || undefined}
        onChange={(e) => {
          setCount(e.target.value.length);
          resize();
          onChange?.(e);
        }}
        className={cn(controlBase, "min-h-20 resize-y px-3 py-2 text-sm", autoResize && "resize-none", showCount && maxLength && "pb-6", className)}
        {...props}
      />
      {showCount && maxLength ? (
        <span className="pointer-events-none absolute end-2.5 bottom-1.5 text-11 text-fg-tertiary tabular">
          {count} / {maxLength}
        </span>
      ) : null}
    </div>
  );
});
