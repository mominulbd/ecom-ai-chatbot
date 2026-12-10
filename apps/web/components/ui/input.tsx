"use client";

import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

export const controlBase = [
  "w-full rounded-md border border-control bg-surface text-fg placeholder:text-fg-tertiary",
  "transition-[border-color,box-shadow] duration-150",
  "hover:border-control-hover focus-visible:border-focus focus-visible:shadow-focus focus-visible:outline-none",
  "disabled:cursor-not-allowed disabled:bg-muted disabled:text-fg-disabled disabled:hover:border-control",
  "aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:shadow-focus-danger",
].join(" ");

const inputVariants = cva(controlBase, {
  variants: {
    size: {
      sm: "h-8 px-2.5 text-13",
      md: "h-10 px-3 text-sm",
      lg: "h-11 px-3.5 text-base",
    },
  },
  defaultVariants: { size: "md" },
});

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size">, VariantProps<typeof inputVariants> {
  leadingIcon?: React.ReactNode;
  /** Element rendered inside the right edge (unit, button, kbd). */
  trailing?: React.ReactNode;
  /** Static prefix text, e.g. "৳" or "+880". */
  prefix?: string;
  invalid?: boolean;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, containerClassName, size, leadingIcon, trailing, prefix, invalid, type = "text", ...props },
  ref,
) {
  const hasAdornment = Boolean(leadingIcon || trailing || prefix);
  const input = (
    <input
      ref={ref}
      type={type}
      aria-invalid={invalid || props["aria-invalid"] || undefined}
      className={cn(
        inputVariants({ size }),
        leadingIcon && "ps-9",
        prefix && "ps-12",
        trailing && "pe-10",
        "[&::-webkit-search-cancel-button]:hidden",
        className,
      )}
      {...props}
    />
  );
  if (!hasAdornment) return input;
  return (
    <div className={cn("relative flex items-center", containerClassName)}>
      {leadingIcon ? (
        <span className="pointer-events-none absolute start-3 flex text-fg-tertiary [&_svg]:size-4">{leadingIcon}</span>
      ) : null}
      {prefix ? (
        <span className="pointer-events-none absolute start-px top-px bottom-px flex w-10 items-center justify-center rounded-s-md border-e border-line bg-subtle text-13 text-fg-secondary">
          {prefix}
        </span>
      ) : null}
      {input}
      {trailing ? <span className="absolute end-2 flex items-center text-fg-tertiary">{trailing}</span> : null}
    </div>
  );
});

/** Password input with a show/hide toggle. */
export const PasswordInput = React.forwardRef<
  HTMLInputElement,
  Omit<InputProps, "type" | "trailing"> & { showLabel: string; hideLabel: string }
>(function PasswordInput({ showLabel, hideLabel, ...props }, ref) {
  const [visible, setVisible] = React.useState(false);
  return (
    <Input
      ref={ref}
      type={visible ? "text" : "password"}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="rounded-sm px-1.5 py-0.5 text-xs font-medium text-fg-secondary hover:bg-hover hover:text-fg focus-visible:shadow-focus focus-visible:outline-none"
          aria-pressed={visible}
        >
          {visible ? hideLabel : showLabel}
        </button>
      }
      className="pe-16"
      {...props}
    />
  );
});
