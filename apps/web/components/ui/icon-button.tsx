"use client";

import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Spinner } from "./spinner";
import { Tooltip } from "./tooltip";

const iconButtonVariants = cva(
  [
    "inline-flex shrink-0 items-center justify-center transition-colors duration-150",
    "focus-visible:outline-none focus-visible:shadow-focus disabled:pointer-events-none disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        primary: "bg-brand text-fg-on-brand shadow-xs hover:bg-brand-hover active:bg-brand-pressed",
        secondary: "border border-line bg-surface text-fg-secondary shadow-xs hover:bg-hover hover:text-fg",
        ghost: "text-fg-secondary hover:bg-hover hover:text-fg data-[state=open]:bg-hover data-[state=open]:text-fg",
        danger: "text-danger-text hover:bg-danger-subtle",
        ai: "bg-ai-subtle text-ai-text hover:brightness-95",
      },
      size: {
        xs: "size-6 rounded-sm [&_svg]:size-3.5",
        sm: "size-8 rounded-md [&_svg]:size-4",
        md: "size-9 rounded-md [&_svg]:size-[18px]",
        lg: "size-11 rounded-lg [&_svg]:size-5",
      },
      round: { true: "rounded-full" },
    },
    defaultVariants: { variant: "ghost", size: "md" },
  },
);

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children">,
    VariantProps<typeof iconButtonVariants> {
  /** Accessible name; also shown as tooltip unless `tooltip={false}`. */
  label: string;
  icon: React.ReactNode;
  tooltip?: boolean;
  tooltipSide?: "top" | "bottom" | "left" | "right";
  loading?: boolean;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { className, variant, size, round, label, icon, tooltip = true, tooltipSide = "bottom", loading, disabled, type, ...props },
  ref,
) {
  const button = (
    <button
      ref={ref}
      type={type ?? "button"}
      aria-label={label}
      className={cn(iconButtonVariants({ variant, size, round }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Spinner /> : icon}
    </button>
  );
  if (!tooltip) return button;
  return (
    <Tooltip content={label} side={tooltipSide}>
      {button}
    </Tooltip>
  );
});
