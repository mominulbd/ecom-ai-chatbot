import { cn } from "@/lib/utils";

export interface ProgressProps {
  /** 0–100 */
  value: number;
  tone?: "brand" | "success" | "warning" | "danger" | "ai";
  size?: "sm" | "md";
  label?: React.ReactNode;
  valueLabel?: React.ReactNode;
  className?: string;
}

const fill = { brand: "bg-brand", success: "bg-success", warning: "bg-warning", danger: "bg-danger", ai: "bg-ai" } as const;

export function Progress({ value, tone = "brand", size = "md", label, valueLabel, className }: ProgressProps) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label || valueLabel ? (
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-fg-secondary">{label}</span>
          <span className="text-fg-tertiary tabular">{valueLabel}</span>
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        className={cn("w-full overflow-hidden rounded-full bg-muted", size === "md" ? "h-2" : "h-1.5")}
      >
        <div className={cn("h-full rounded-full transition-[width] duration-500 ease-out", fill[tone])} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
