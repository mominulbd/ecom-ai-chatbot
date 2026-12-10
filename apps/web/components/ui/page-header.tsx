import { ChevronRight } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { cn } from "@/lib/utils";

export interface Crumb {
  label: React.ReactNode;
  href?: string;
}

export interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  breadcrumbs?: Crumb[];
  /** Right-aligned buttons. */
  actions?: React.ReactNode;
  /** Leading icon tile. */
  icon?: React.ReactNode;
  /** Badges next to the title (e.g. status, "Beta"). */
  meta?: React.ReactNode;
  /** Tabs / filter bar rendered below. */
  children?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, description, breadcrumbs, actions, icon, meta, children, className }: PageHeaderProps) {
  return (
    <header className={cn("flex flex-col gap-4", className)}>
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1 text-13 text-fg-tertiary">
            {breadcrumbs.map((c, i) => {
              const last = i === breadcrumbs.length - 1;
              return (
                <li key={i} className="flex min-w-0 items-center gap-1">
                  {c.href && !last ? (
                    <Link href={c.href} className="max-w-[200px] truncate rounded-sm hover:text-fg focus-visible:shadow-focus focus-visible:outline-none">
                      {c.label}
                    </Link>
                  ) : (
                    <span aria-current={last ? "page" : undefined} className={cn("max-w-[280px] truncate", last && "text-fg-secondary")}>
                      {c.label}
                    </span>
                  )}
                  {!last ? <ChevronRight className="size-3.5 shrink-0 rtl:rotate-180" aria-hidden /> : null}
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          {icon ? (
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-brand/15 bg-brand-subtle text-brand-text shadow-xs [&_svg]:size-5">
              {icon}
            </div>
          ) : null}
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-fg">{title}</h1>
              {meta}
            </div>
            {description ? <p className="max-w-3xl text-sm text-fg-secondary">{description}</p> : null}
          </div>
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </header>
  );
}
