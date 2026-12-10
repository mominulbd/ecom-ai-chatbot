"use client";

import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import * as React from "react";
import { cn } from "@/lib/utils";

export const TooltipProvider = TooltipPrimitive.Provider;
export const TooltipRoot = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export const TooltipContent = React.forwardRef<
  React.ComponentRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(function TooltipContent({ className, sideOffset = 6, children, ...props }, ref) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        ref={ref}
        sideOffset={sideOffset}
        className={cn(
          "z-[70] max-w-xs rounded-md bg-inverse px-2.5 py-1.5 text-xs font-medium text-fg-inverse shadow-md",
          "data-[state=closed]:animate-fade-out data-[state=delayed-open]:animate-fade-in",
          className,
        )}
        {...props}
      >
        {children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
});

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactElement;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  delayDuration?: number;
  /** Render a keyboard shortcut hint next to the label. */
  shortcut?: string;
  disabled?: boolean;
}

/** Convenience wrapper: `<Tooltip content="Save"><Button/></Tooltip>`. Needs <TooltipProvider> above. */
export function Tooltip({ content, children, side = "top", align = "center", delayDuration, shortcut, disabled }: TooltipProps) {
  if (disabled || content == null || content === "") return children;
  return (
    <TooltipPrimitive.Root delayDuration={delayDuration}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipContent side={side} align={align}>
        <span className="flex items-center gap-2">
          {content}
          {shortcut ? (
            <kbd className="rounded-xs bg-white/15 px-1 font-mono text-[10px] leading-4 text-current">{shortcut}</kbd>
          ) : null}
        </span>
      </TooltipContent>
    </TooltipPrimitive.Root>
  );
}
