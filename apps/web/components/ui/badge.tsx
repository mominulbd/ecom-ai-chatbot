import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full border font-medium [&_svg]:size-3 [&_svg]:shrink-0",
  {
    variants: {
      tone: {
        neutral: "border-line bg-muted text-fg-secondary",
        brand: "border-transparent bg-brand-subtle text-brand-text",
        success: "border-transparent bg-success-subtle text-success-text",
        warning: "border-transparent bg-warning-subtle text-warning-text",
        danger: "border-transparent bg-danger-subtle text-danger-text",
        info: "border-transparent bg-info-subtle text-info-text",
        ai: "border-transparent bg-ai-subtle text-ai-text",
        outline: "border-line bg-transparent text-fg-secondary",
        solid: "border-transparent bg-brand text-white",
      },
      size: {
        sm: "h-5 px-2 text-11",
        md: "h-6 px-2.5 text-xs",
      },
    },
    defaultVariants: { tone: "neutral", size: "md" },
  },
);

const dotColor: Record<NonNullable<VariantProps<typeof badgeVariants>["tone"]>, string> = {
  neutral: "bg-fg-tertiary",
  brand: "bg-brand",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
  ai: "bg-ai",
  outline: "bg-fg-tertiary",
  solid: "bg-white",
};

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  dot?: boolean;
  /** Pulsing dot, e.g. "live". */
  pulse?: boolean;
  icon?: React.ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
}

export function Badge({ className, tone, size, dot, pulse, icon, onRemove, removeLabel = "Remove", children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone, size }), className)} {...props}>
      {dot ? (
        <span className="relative flex size-1.5">
          {pulse ? <span className={cn("absolute inset-0 animate-ping rounded-full opacity-60", dotColor[tone ?? "neutral"])} /> : null}
          <span className={cn("relative size-1.5 rounded-full", dotColor[tone ?? "neutral"])} />
        </span>
      ) : null}
      {icon}
      <span className="truncate">{children}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          className="-me-1 rounded-full p-0.5 opacity-70 hover:bg-black/5 hover:opacity-100 focus-visible:shadow-focus focus-visible:outline-none dark:hover:bg-white/10"
        >
          <X />
        </button>
      ) : null}
    </span>
  );
}
