"use client";

import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as React from "react";
import { cn } from "@/lib/utils";

export interface SwitchProps extends React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root> {
  size?: "sm" | "md";
  label?: React.ReactNode;
  description?: React.ReactNode;
  /** Use violet for AI on/off toggles. */
  tone?: "brand" | "ai" | "success";
}

export const Switch = React.forwardRef<React.ComponentRef<typeof SwitchPrimitive.Root>, SwitchProps>(function Switch(
  { className, size = "md", label, description, tone = "brand", id, ...props },
  ref,
) {
  const autoId = React.useId();
  const sid = id ?? `sw${autoId}`;
  const control = (
    <SwitchPrimitive.Root
      ref={ref}
      id={sid}
      className={cn(
        "peer inline-flex shrink-0 items-center rounded-full bg-track-off p-0.5 transition-colors",
        "focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
        tone === "brand" && "data-[state=checked]:bg-brand",
        tone === "ai" && "data-[state=checked]:bg-ai",
        tone === "success" && "data-[state=checked]:bg-success",
        size === "md" ? "h-6 w-11" : "h-5 w-9",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "pointer-events-none block rounded-full bg-knob shadow-sm transition-transform duration-200 data-[state=unchecked]:translate-x-0 rtl:data-[state=checked]:-translate-x-full",
          size === "md" ? "size-5 data-[state=checked]:translate-x-5" : "size-4 data-[state=checked]:translate-x-4",
        )}
      />
    </SwitchPrimitive.Root>
  );
  if (!label) return control;
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={sid} className="flex cursor-pointer flex-col text-sm text-fg">
        <span className="font-medium">{label}</span>
        {description ? <span className="text-13 text-fg-tertiary">{description}</span> : null}
      </label>
      {control}
    </div>
  );
});
