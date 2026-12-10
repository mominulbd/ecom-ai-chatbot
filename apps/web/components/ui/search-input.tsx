"use client";

import { Search, X } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Kbd } from "./kbd";

export interface SearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "size"> {
  value?: string;
  defaultValue?: string;
  /** Called on every keystroke. */
  onValueChange?: (value: string) => void;
  /** Called after `debounceMs` of inactivity (default 300ms). */
  onDebouncedChange?: (value: string) => void;
  debounceMs?: number;
  /** Keyboard shortcut that focuses the input, e.g. "/" or "k" (with ⌘/Ctrl). */
  shortcut?: "/" | "mod+k";
  clearLabel?: string;
  size?: "sm" | "md";
  containerClassName?: string;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  {
    value: controlled,
    defaultValue = "",
    onValueChange,
    onDebouncedChange,
    debounceMs = 300,
    shortcut,
    clearLabel = "Clear",
    size = "md",
    className,
    containerClassName,
    onKeyDown,
    ...props
  },
  forwardedRef,
) {
  const [inner, setInner] = React.useState(defaultValue);
  const value = controlled ?? inner;
  const ref = React.useRef<HTMLInputElement | null>(null);
  const debounced = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => () => {
    if (debounced.current) clearTimeout(debounced.current);
  }, []);

  React.useEffect(() => {
    if (!shortcut) return;
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (shortcut === "/" && e.key === "/" && !typing) {
        e.preventDefault();
        ref.current?.focus();
      }
      if (shortcut === "mod+k" && e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        ref.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut]);

  function update(next: string) {
    if (controlled === undefined) setInner(next);
    onValueChange?.(next);
    if (onDebouncedChange) {
      if (debounced.current) clearTimeout(debounced.current);
      debounced.current = setTimeout(() => onDebouncedChange(next), debounceMs);
    }
  }

  return (
    <div className={cn("relative flex items-center", containerClassName)}>
      <Search className="pointer-events-none absolute start-3 size-4 text-fg-tertiary" aria-hidden />
      <input
        ref={(node) => {
          ref.current = node;
          if (typeof forwardedRef === "function") forwardedRef(node);
          else if (forwardedRef) forwardedRef.current = node;
        }}
        type="search"
        role="searchbox"
        value={value}
        onChange={(e) => update(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.stopPropagation();
            update("");
          }
          onKeyDown?.(e);
        }}
        className={cn(
          "w-full rounded-md border border-control bg-surface ps-9 text-fg placeholder:text-fg-tertiary",
          "transition-[border-color,box-shadow] hover:border-control-hover focus-visible:border-focus focus-visible:shadow-focus focus-visible:outline-none",
          "[&::-webkit-search-cancel-button]:hidden",
          size === "sm" ? "h-8 text-13" : "h-10 text-sm",
          value || shortcut ? "pe-14" : "pe-3",
          className,
        )}
        {...props}
      />
      <div className="absolute end-2 flex items-center gap-1">
        {value ? (
          <button
            type="button"
            onClick={() => {
              update("");
              ref.current?.focus();
            }}
            aria-label={clearLabel}
            className="rounded-sm p-1 text-fg-tertiary hover:bg-hover hover:text-fg focus-visible:shadow-focus focus-visible:outline-none"
          >
            <X className="size-3.5" />
          </button>
        ) : shortcut ? (
          <span className="flex items-center gap-0.5" aria-hidden>
            {shortcut === "mod+k" ? (
              <>
                <Kbd>⌘</Kbd>
                <Kbd>K</Kbd>
              </>
            ) : (
              <Kbd>/</Kbd>
            )}
          </span>
        ) : null}
      </div>
    </div>
  );
});
