import * as React from "react";
import { cn } from "@/lib/utils";

export function Kbd({ className, children, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-xs border border-line border-b-2 bg-surface px-1 font-mono text-[11px] font-medium leading-none text-fg-secondary",
        className,
      )}
      {...props}
    >
      {children}
    </kbd>
  );
}
