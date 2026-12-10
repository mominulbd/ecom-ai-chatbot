import * as React from "react";
import { cn } from "@/lib/utils";

/** Card-styled, horizontally scrollable table container. */
export function TableContainer({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("relative w-full overflow-x-auto rounded-xl border border-line bg-surface shadow-xs", className)} {...props} />;
}

export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return <table className={cn("w-full caption-bottom border-collapse text-sm", className)} {...props} />;
}

export function TableHeader({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("bg-subtle [&_tr]:border-b [&_tr]:border-line", className)} {...props} />;
}

export function TableBody({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

export function TableRow({
  className,
  selected,
  interactive,
  ...props
}: React.HTMLAttributes<HTMLTableRowElement> & { selected?: boolean; interactive?: boolean }) {
  return (
    <tr
      data-selected={selected || undefined}
      className={cn(
        "border-b border-line-subtle transition-colors",
        interactive && "cursor-pointer hover:bg-hover",
        "data-[selected]:bg-brand-subtle",
        className,
      )}
      {...props}
    />
  );
}

export function TableHead({
  className,
  align = "start",
  ...props
}: Omit<React.ThHTMLAttributes<HTMLTableCellElement>, "align"> & { align?: "start" | "end" | "center" }) {
  return (
    <th
      scope="col"
      className={cn(
        "h-10 whitespace-nowrap px-4 text-xs font-semibold text-fg-secondary",
        align === "start" && "text-start",
        align === "end" && "text-end",
        align === "center" && "text-center",
        className,
      )}
      {...props}
    />
  );
}

export function TableCell({
  className,
  align = "start",
  ...props
}: Omit<React.TdHTMLAttributes<HTMLTableCellElement>, "align"> & { align?: "start" | "end" | "center" }) {
  return (
    <td
      className={cn(
        "px-4 py-3 align-middle text-fg",
        align === "end" && "text-end tabular",
        align === "center" && "text-center",
        className,
      )}
      {...props}
    />
  );
}

export function TableCaption({ className, ...props }: React.HTMLAttributes<HTMLTableCaptionElement>) {
  return <caption className={cn("py-3 text-13 text-fg-tertiary", className)} {...props} />;
}
