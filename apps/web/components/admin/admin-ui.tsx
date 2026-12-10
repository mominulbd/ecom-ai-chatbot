"use client";

import type { ChannelHealth, HealthLevel } from "@ecom/contracts";
import { Check, Copy } from "lucide-react";
import * as React from "react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { ChannelIcon, toChannelKind } from "@/components/ui/channel-icon";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { CHANNEL_NAMES, relative } from "./admin-format";

const LEVEL_TONE: Record<HealthLevel, BadgeTone> = { healthy: "success", at_risk: "warning", broken: "danger" };
const LEVEL_LABEL: Record<HealthLevel, string> = { healthy: "Healthy", at_risk: "At risk", broken: "Broken" };

export function HealthBadge({ level, size = "md" }: { level: HealthLevel; size?: "sm" | "md" }) {
  return (
    <Badge tone={LEVEL_TONE[level]} size={size} dot pulse={level === "broken"}>
      {LEVEL_LABEL[level]}
    </Badge>
  );
}

export function TenantStatusBadge({ status }: { status: "active" | "suspended" }) {
  return status === "active" ? (
    <Badge tone="success" size="sm" dot>
      Active
    </Badge>
  ) : (
    <Badge tone="danger" size="sm" dot>
      Suspended
    </Badge>
  );
}

/** Channel mark with a health dot; used in dense tenant rows. */
export function ChannelChip({ type, level }: { type: string; level: HealthLevel }) {
  const dot = level === "healthy" ? "bg-success" : level === "at_risk" ? "bg-warning" : "bg-danger";
  return (
    <Tooltip content={`${CHANNEL_NAMES[type] ?? type} · ${LEVEL_LABEL[level]}`}>
      <span className="relative inline-flex size-7 items-center justify-center rounded-md border border-line bg-surface">
        <ChannelIcon channel={toChannelKind(type)} size={15} />
        <span className={cn("absolute -end-0.5 -top-0.5 size-2 rounded-full ring-2 ring-surface", dot)} />
      </span>
    </Tooltip>
  );
}

export function ChannelLabel({ type, name, externalId }: { type: string; name: string; externalId?: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <ChannelIcon channel={toChannelKind(type)} variant="badge" size={26} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-13 font-medium">{name}</span>
        <span className="truncate text-11 text-fg-tertiary">
          {CHANNEL_NAMES[type] ?? type}
          {externalId ? (
            <>
              {" · "}
              <span className="font-mono">{externalId}</span>
            </>
          ) : null}
        </span>
      </span>
    </span>
  );
}

/** Monospace id with copy-to-clipboard (technical ids stay Latin). */
export function CopyId({ value, className, truncate = true }: { value: string; className?: string; truncate?: boolean }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        });
      }}
      className={cn(
        "group inline-flex max-w-full items-center gap-1 rounded px-1 font-mono text-11 text-fg-tertiary transition-colors hover:bg-hover hover:text-fg-secondary",
        className,
      )}
      title={value}
    >
      <span className={cn(truncate && "max-w-[11rem] truncate")}>{value}</span>
      {copied ? <Check className="size-3 shrink-0 text-success" /> : <Copy className="size-3 shrink-0 opacity-0 group-hover:opacity-100" />}
    </button>
  );
}

const CHECK_TONE: Record<string, string> = {
  ok: "bg-success",
  warn: "bg-warning",
  fail: "bg-danger",
  unknown: "bg-fg-tertiary/40",
};

const CHECK_LABEL: Record<string, string> = {
  token_valid: "Token",
  webhook_subscribed: "Webhook",
  permissions: "Permissions",
  recent_events: "Recent events",
  send_errors: "Send errors",
  ig_message_access: "IG message access",
  wa_quality: "WA quality",
  wa_coexistence: "Coexistence",
  business_agent_conflict: "Business Agent",
};

/** Compact row of check dots with tooltips (token, webhook, events...). */
export function HealthChecks({ health }: { health: ChannelHealth }) {
  if (health.checks.length === 0) {
    return <span className="text-11 text-fg-tertiary">No checks yet</span>;
  }
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {health.checks.map((c) => (
        <Tooltip
          key={c.key}
          content={
            <span className="flex max-w-xs flex-col gap-0.5">
              <span className="font-medium">
                {CHECK_LABEL[c.key] ?? c.key}: {c.status}
              </span>
              {c.detail ? <span className="text-fg-tertiary">{c.detail}</span> : null}
              {c.checkedAt ? <span className="text-fg-tertiary">checked {relative(c.checkedAt)}</span> : null}
            </span>
          }
        >
          <span className="inline-flex items-center gap-1 rounded-full border border-line px-1.5 py-0.5 text-11 text-fg-secondary">
            <span className={cn("size-1.5 rounded-full", CHECK_TONE[c.status])} />
            {CHECK_LABEL[c.key] ?? c.key}
          </span>
        </Tooltip>
      ))}
    </span>
  );
}

/** Small key/value grid for detail panes. */
export function KeyValue({ items, className }: { items: { label: string; value: React.ReactNode }[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-6 gap-y-2.5 text-13", className)}>
      {items.map((it) => (
        <React.Fragment key={it.label}>
          <dt className="text-fg-tertiary">{it.label}</dt>
          <dd className="min-w-0 text-fg">{it.value}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

/** Cursor stack for "Previous / Next" keyset pagination. */
export function useCursorPager(resetKey: string) {
  const [stack, setStack] = React.useState<(string | undefined)[]>([undefined]);
  React.useEffect(() => setStack([undefined]), [resetKey]);
  const cursor = stack[stack.length - 1];
  return {
    cursor,
    page: stack.length,
    hasPrevious: stack.length > 1,
    next: (c: string | null) => c && setStack((s) => [...s, c]),
    previous: () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)),
    reset: () => setStack([undefined]),
  };
}

/** Filter bar wrapper (consistent spacing above dense tables). */
export function FilterBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-2", className)}>{children}</div>;
}

export function TableSkeletonRows({ rows = 8, cols }: { rows?: number; cols: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <tr key={i} className="border-b border-line-subtle">
          {Array.from({ length: cols }, (_, j) => (
            <td key={j} className="px-4 py-3.5">
              <span className="block h-3.5 animate-pulse rounded bg-muted" style={{ width: `${45 + ((i * 7 + j * 13) % 45)}%` }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
