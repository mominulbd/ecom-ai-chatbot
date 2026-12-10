import { AlertCircle, AlertTriangle, CheckCircle2, Info, Sparkles, X } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

const tones = {
  info: { box: "border-info/25 bg-info-subtle", icon: "text-info", Icon: Info },
  success: { box: "border-success/25 bg-success-subtle", icon: "text-success", Icon: CheckCircle2 },
  warning: { box: "border-warning/30 bg-warning-subtle", icon: "text-warning", Icon: AlertTriangle },
  danger: { box: "border-danger/25 bg-danger-subtle", icon: "text-danger", Icon: AlertCircle },
  ai: { box: "border-ai/25 bg-ai-subtle", icon: "text-ai", Icon: Sparkles },
} as const;

export interface AlertProps {
  tone?: keyof typeof tones;
  title?: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
  icon?: React.ReactNode;
  className?: string;
}

/** Inline alert banner (design-system "Alert Banner"). */
export function Alert({ tone = "info", title, children, action, onDismiss, dismissLabel = "Dismiss", icon, className }: AlertProps) {
  const cfg = tones[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex items-start gap-3 rounded-lg border px-4 py-3", cfg.box, className)}>
      <span className={cn("mt-0.5 flex shrink-0 [&_svg]:size-[18px]", cfg.icon)}>{icon ?? <cfg.Icon />}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
        {title ? <p className="font-semibold text-fg">{title}</p> : null}
        {children ? <div className="text-fg-secondary">{children}</div> : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2 self-center">{action}</div> : null}
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="-me-1 rounded-md p-1 text-fg-tertiary hover:bg-black/5 hover:text-fg focus-visible:shadow-focus focus-visible:outline-none dark:hover:bg-white/10"
        >
          <X className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
