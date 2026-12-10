"use client";

import { Check } from "lucide-react";
import * as React from "react";
import { useFormat } from "@/hooks/use-format";
import { cn } from "@/lib/utils";

export interface StepItem {
  title: React.ReactNode;
  hint?: React.ReactNode;
}

export interface StepperProps {
  steps: StepItem[];
  /** 0-based index of the current step. */
  current: number;
  orientation?: "horizontal" | "vertical";
  /** Allow clicking completed steps. */
  onStepClick?: (index: number) => void;
  className?: string;
}

export function Stepper({ steps, current, orientation = "horizontal", onStepClick, className }: StepperProps) {
  const fmt = useFormat();
  const vertical = orientation === "vertical";
  return (
    <ol className={cn("flex", vertical ? "flex-col gap-0" : "items-start gap-2", className)}>
      {steps.map((step, i) => {
        const status = i < current ? "complete" : i === current ? "current" : "upcoming";
        const clickable = onStepClick && status === "complete";
        const Comp = clickable ? "button" : "div";
        return (
          <li
            key={i}
            className={cn("relative flex", vertical ? "flex-col" : "min-w-0 items-center gap-3", !vertical && i < steps.length - 1 && "flex-1")}
          >
            <Comp
              type={clickable ? "button" : undefined}
              onClick={clickable ? () => onStepClick(i) : undefined}
              aria-current={status === "current" ? "step" : undefined}
              className={cn(
                "group flex items-start gap-3 rounded-lg text-start",
                vertical ? "py-2" : "shrink-0 items-center",
                clickable && "focus-visible:shadow-focus focus-visible:outline-none",
              )}
            >
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-13 font-semibold tabular transition-colors",
                  status === "complete" && "border-brand bg-brand text-white",
                  status === "current" && "border-brand bg-brand-subtle text-brand-text ring-4 ring-brand/15",
                  status === "upcoming" && "border-line bg-surface text-fg-tertiary",
                  clickable && "group-hover:bg-brand-hover",
                )}
              >
                {status === "complete" ? <Check className="size-4" strokeWidth={3} /> : fmt.digits(i + 1)}
              </span>
              <span className={cn("flex min-w-0 flex-col", !vertical && status !== "current" && "max-sm:hidden")}>
                <span className={cn("truncate text-sm font-medium", status === "upcoming" ? "text-fg-tertiary" : "text-fg")}>{step.title}</span>
                {step.hint ? <span className="truncate text-xs text-fg-tertiary">{step.hint}</span> : null}
              </span>
            </Comp>
            {i < steps.length - 1 ? (
              <span
                aria-hidden
                className={cn(
                  vertical ? "ms-[15px] h-6 w-0.5" : "h-0.5 min-w-6 flex-1 rounded-full",
                  i < current ? "bg-brand" : "bg-line",
                )}
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
