"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export const Label = React.forwardRef<HTMLLabelElement, React.LabelHTMLAttributes<HTMLLabelElement> & { required?: boolean }>(
  function Label({ className, children, required, ...props }, ref) {
    return (
      <label ref={ref} className={cn("text-13 font-medium text-fg", className)} {...props}>
        {children}
        {required ? (
          <span aria-hidden className="ms-0.5 text-danger-text">
            *
          </span>
        ) : null}
      </label>
    );
  },
);

export interface FieldProps {
  label?: React.ReactNode;
  /** Helper text below the control. Replaced by `error` when present. */
  hint?: React.ReactNode;
  error?: React.ReactNode;
  required?: boolean;
  /** Optional element aligned to the right of the label (e.g. "Forgot password?" link). */
  labelAside?: React.ReactNode;
  className?: string;
  id?: string;
  /**
   * Render prop receiving the ids to wire into the control (`id`, `aria-describedby`, `aria-invalid`).
   * Or pass a single element child and the props are injected automatically.
   */
  children:
    | React.ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>
    | ((ids: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => React.ReactNode);
}

/** Label + control + helper/error text with correct aria wiring. */
export function Field({ label, hint, error, required, labelAside, className, id: idProp, children }: FieldProps) {
  const autoId = React.useId();
  const id = idProp ?? `f${autoId}`;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const controlProps = { id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined };

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label || labelAside ? (
        <div className="flex items-center justify-between gap-2">
          {label ? (
            <Label htmlFor={id} required={required}>
              {label}
            </Label>
          ) : (
            <span />
          )}
          {labelAside}
        </div>
      ) : null}
      {typeof children === "function" ? children(controlProps) : React.cloneElement(children, controlProps)}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger-text">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-fg-tertiary">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
