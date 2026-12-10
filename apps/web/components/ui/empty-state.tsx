import * as React from "react";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Primary + secondary actions. */
  actions?: React.ReactNode;
  /** Optional "watch how" link or tip below the actions. */
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg";
  tone?: "brand" | "ai" | "neutral";
  className?: string;
}

/** Illustration-style empty state: layered icon badge + title + description + CTA. */
export function EmptyState({ icon, title, description, actions, footer, size = "md", tone = "brand", className }: EmptyStateProps) {
  const ring =
    tone === "ai" ? "bg-ai-subtle text-ai-text" : tone === "neutral" ? "bg-muted text-fg-secondary" : "bg-brand-subtle text-brand-text";
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        size === "sm" && "gap-3 px-4 py-8",
        size === "md" && "gap-4 px-6 py-12",
        size === "lg" && "gap-5 px-6 py-20",
        className,
      )}
    >
      {icon ? (
        <div className="relative">
          <div className={cn("absolute inset-0 -m-3 rounded-full opacity-50 blur-xl", ring)} aria-hidden />
          <div
            className={cn(
              "relative flex items-center justify-center rounded-2xl border border-line bg-surface shadow-sm",
              size === "sm" ? "size-12" : "size-16",
            )}
          >
            <div
              className={cn(
                "flex items-center justify-center rounded-xl",
                ring,
                size === "sm" ? "size-9 [&_svg]:size-[18px]" : "size-11 [&_svg]:size-6",
              )}
            >
              {icon}
            </div>
          </div>
        </div>
      ) : null}
      <div className="flex max-w-md flex-col gap-1.5">
        <h3 className={cn("font-semibold text-fg", size === "sm" ? "text-sm" : "text-lg")}>{title}</h3>
        {description ? <p className={cn("text-fg-secondary", size === "sm" ? "text-13" : "text-sm")}>{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center justify-center gap-2">{actions}</div> : null}
      {footer ? <div className="text-13 text-fg-tertiary">{footer}</div> : null}
    </div>
  );
}
