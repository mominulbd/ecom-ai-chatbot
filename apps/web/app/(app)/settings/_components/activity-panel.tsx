"use client";

import type { AuditLogEntry, AuditLogPage } from "@ecom/contracts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Activity, ArrowRight, Bot, Cog, Headset, History, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SkeletonListItem } from "@/components/ui/skeleton";
import { useFormat } from "@/hooks/use-format";
import { api } from "@/lib/api";
import type { ApiError } from "@/lib/api-error";
import { apiQueryKey, useApiQuery } from "@/lib/query";

const PAGE_SIZE = 30;
const ALL = "__all";

/** Renders a diff value compactly; keeps technical values Latin. */
function formatValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "string") return v.length > 80 ? `${v.slice(0, 80)}…` : v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  const s = JSON.stringify(v);
  return s.length > 80 ? `${s.slice(0, 80)}…` : s;
}

function DiffList({ diff }: { diff: Record<string, unknown> }) {
  const t = useTranslations("settings.activity");
  const entries = Object.entries(diff).slice(0, 6);
  if (entries.length === 0) return null;
  return (
    <dl className="mt-2 flex flex-col gap-1 rounded-lg border border-line-subtle bg-subtle px-3 py-2 text-xs">
      {entries.map(([key, value]) => {
        const change = value && typeof value === "object" && "from" in value && "to" in value ? (value as { from: unknown; to: unknown }) : null;
        return (
          <div key={key} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <dt className="font-mono text-fg-tertiary">{key}</dt>
            <dd className="flex min-w-0 items-center gap-1.5 text-fg-secondary" dir="auto">
              {change ? (
                <>
                  <span className="sr-only">{t("from")}</span>
                  <span className="truncate line-through decoration-fg-tertiary/50">{formatValue(change.from)}</span>
                  <ArrowRight className="size-3 shrink-0 text-fg-tertiary rtl:rotate-180" aria-hidden />
                  <span className="sr-only">{t("to")}</span>
                  <span className="truncate font-medium text-fg">{formatValue(change.to)}</span>
                </>
              ) : (
                <span className="truncate">{formatValue(value)}</span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function ActorAvatar({ entry }: { entry: AuditLogEntry }) {
  if (entry.actorType === "ai")
    return (
      <span className="flex size-8 items-center justify-center rounded-full bg-ai-subtle text-ai-text">
        <Bot className="size-4" />
      </span>
    );
  if (entry.actorType === "system")
    return (
      <span className="flex size-8 items-center justify-center rounded-full bg-muted text-fg-secondary">
        <Cog className="size-4" />
      </span>
    );
  if (entry.actorType === "platform_admin")
    return (
      <span className="flex size-8 items-center justify-center rounded-full bg-warning-subtle text-warning-text">
        <Headset className="size-4" />
      </span>
    );
  return <Avatar name={entry.actor?.name ?? "?"} size="sm" />;
}

export function ActivityPanel() {
  const t = useTranslations("settings.activity");
  const fmt = useFormat();
  const [actorId, setActorId] = React.useState<string>(ALL);
  const members = useApiQuery("listMembers");

  const query = { limit: PAGE_SIZE, ...(actorId !== ALL ? { actorId } : {}) };
  const feed = useInfiniteQuery<AuditLogPage, ApiError>({
    // Prefix matches useInvalidate("listAuditLogs").
    queryKey: [...apiQueryKey("listAuditLogs", { query }), "infinite"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api.call("listAuditLogs", { query: { ...query, ...(pageParam ? { cursor: pageParam as string } : {}) }, signal }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: 15_000,
  });

  const entries = feed.data?.pages.flatMap((p) => p.items) ?? [];

  function actionLabel(action: string): string {
    const key = `actions.${action.replace(/\./g, "_")}`;
    return t.has(key as "actions.workspace_created") ? t(key as "actions.workspace_created") : action;
  }

  function actorName(entry: AuditLogEntry): string {
    if (entry.actorType === "ai") return t("aiActor");
    if (entry.actorType === "system") return t("system");
    if (entry.actorType === "platform_admin") return entry.actor?.name ?? t("supportActor");
    return entry.actor?.name ?? t("system");
  }

  // Group by Dhaka calendar day for scanability.
  const groups = React.useMemo(() => {
    const out: { day: string; items: AuditLogEntry[] }[] = [];
    for (const e of entries) {
      const day = fmt.date(e.createdAt);
      const last = out.at(-1);
      if (last && last.day === day) last.items.push(e);
      else out.push({ day, items: [e] });
    }
    return out;
  }, [entries, fmt]);

  return (
    <Card>
      <CardHeader
        icon={<History />}
        title={t("heading")}
        description={t("description")}
        actions={
          <div className="w-56">
            <Select value={actorId} onValueChange={setActorId}>
              <SelectTrigger size="sm" leadingIcon={<Users />} aria-label={t("filter")}>
                <SelectValue placeholder={t("filter")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t("allPeople")}</SelectItem>
                {(members.data?.items ?? []).map((m) => (
                  <SelectItem key={m.userId} value={m.userId}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      />
      <div className="border-t border-line">
        {feed.isError ? (
          <ErrorState size="sm" error={feed.error} onRetry={() => void feed.refetch()} retrying={feed.isFetching} />
        ) : feed.isPending ? (
          <div className="flex flex-col gap-1 p-4" aria-busy>
            {Array.from({ length: 6 }, (_, i) => (
              <SkeletonListItem key={i} />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <EmptyState size="sm" tone="neutral" icon={<Activity />} title={t("emptyTitle")} description={t("emptyDescription")} />
        ) : (
          <div className="flex flex-col">
            {groups.map((g) => (
              <section key={g.day} aria-label={g.day}>
                <h3 className="sticky top-0 z-[1] border-b border-line-subtle bg-subtle/95 px-5 py-2 text-xs font-semibold text-fg-tertiary backdrop-blur">{g.day}</h3>
                <ol className="flex flex-col">
                  {g.items.map((e) => (
                    <li key={e.id} className="flex gap-3 border-b border-line-subtle px-5 py-3.5 last:border-b-0">
                      <ActorAvatar entry={e} />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <p className="text-sm text-fg-secondary">
                          <span className="font-medium text-fg">{actorName(e)}</span>{" "}
                          {e.actorType === "platform_admin" || e.impersonationId ? (
                            <Badge size="sm" tone="warning" icon={<Headset />} className="me-1 align-middle">
                              {t("supportBadge")}
                            </Badge>
                          ) : null}
                          {actionLabel(e.action)}
                        </p>
                        {e.diff ? <DiffList diff={e.diff} /> : null}
                      </div>
                      <time dateTime={e.createdAt} className="shrink-0 text-xs text-fg-tertiary tabular" title={fmt.dateTime(e.createdAt)}>
                        {fmt.time(e.createdAt)}
                      </time>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
            {feed.hasNextPage ? (
              <div className="flex justify-center p-4">
                <Button variant="secondary" size="sm" loading={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>
                  {t("loadMore")}
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </Card>
  );
}
