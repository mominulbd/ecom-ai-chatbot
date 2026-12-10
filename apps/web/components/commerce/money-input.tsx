"use client";

import * as React from "react";
import { Input, type InputProps } from "@/components/ui/input";
import { inputToMinor, minorToInput } from "./commerce-utils";

export interface MoneyInputProps extends Omit<InputProps, "value" | "onChange" | "prefix" | "type"> {
  /** Amount in poisha (null = empty). */
  value: number | null;
  onValueChange: (minor: number | null, valid: boolean) => void;
}

/**
 * BDT amount input. Shows taka with a ৳ prefix, accepts Bangla digits, commas and "৳/tk/টাকা",
 * and reports poisha integers. Invalid text is kept while typing and flagged via `valid = false`.
 */
export const MoneyInput = React.forwardRef<HTMLInputElement, MoneyInputProps>(function MoneyInput({ value, onValueChange, invalid, ...props }, ref) {
  const [text, setText] = React.useState(() => minorToInput(value));
  const [bad, setBad] = React.useState(false);
  const lastEmitted = React.useRef<number | null>(value);

  React.useEffect(() => {
    if (value !== lastEmitted.current) {
      lastEmitted.current = value;
      setText(minorToInput(value));
      setBad(false);
    }
  }, [value]);

  return (
    <Input
      ref={ref}
      {...props}
      prefix="৳"
      inputMode="decimal"
      autoComplete="off"
      className="tabular"
      value={text}
      invalid={invalid || bad}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        const minor = inputToMinor(next);
        const ok = next.trim() === "" || minor !== null;
        setBad(!ok);
        lastEmitted.current = minor;
        onValueChange(minor, ok);
      }}
      onBlur={(e) => {
        const minor = inputToMinor(text);
        if (minor !== null) setText(minorToInput(minor));
        props.onBlur?.(e);
      }}
    />
  );
});
