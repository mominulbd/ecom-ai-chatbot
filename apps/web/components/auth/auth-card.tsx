import type * as React from "react";
import { cn } from "@/lib/utils";

export function AuthHeading({ title, subtitle, icon }: { title: React.ReactNode; subtitle?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col gap-2">
      {icon ? (
        <div className="mb-2 flex size-12 items-center justify-center rounded-xl border border-brand/15 bg-brand-subtle text-brand-text [&_svg]:size-6">
          {icon}
        </div>
      ) : null}
      <h1 className="text-3xl font-semibold tracking-tight text-fg">{title}</h1>
      {subtitle ? <p className="text-sm text-fg-secondary">{subtitle}</p> : null}
    </div>
  );
}

export function AuthFooterLink({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("mt-8 text-center text-sm text-fg-secondary", className)}>{children}</p>;
}
