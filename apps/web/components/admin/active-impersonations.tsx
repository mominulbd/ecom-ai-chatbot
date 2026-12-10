"use client";

import type { Impersonation } from "@ecom/contracts";
import { ArrowUpRight, Eye, PencilLine, ShieldAlert, Square } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { useToastError } from "@/hooks/use-api-error";
import { WORKSPACE_COOKIE } from "@/lib/api";
import { useApiMutation, useApiQuery, useInvalidate } from "@/lib/query";
import { countdown, dateTime, relative } from "./admin-format";

function isActive(s: Impersonation, now: number) {
  return s.endedAt === null && new Date(s.expiresAt).getTime() > now;
}

/**
 * Live support sessions (all admins) with countdown + End, and the most recent ended sessions.
 * Rendered on the tenants page; the merchant-side red banner links back to the admin console to end a session.
 */
export function ActiveImpersonations({ workspaceId, showRecent = false }: { workspaceId?: string; showRecent?: boolean }) {
  const q = useApiQuery("adminActiveImpersonations", undefined, { refetchInterval: 30_000 });
  const me = useApiQuery("me", undefined, { staleTime: 5 * 60_000 });
  const invalidate = useInvalidate();
  const toastError = useToastError();
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const end = useApiMutation("adminEndImpersonation", {
    onSuccess: async () => {
      toast.success("Support session ended");
      await invalidate("adminActiveImpersonations", "me", "adminAuditLogs");
    },
    onError: (e) => toastError("Could not end the session", e),
  });

  const items = (q.data?.items ?? []).filter((s) => !workspaceId || s.workspaceId === workspaceId);
  const active = items.filter((s) => isActive(s, now));
  const recent = items.filter((s) => !isActive(s, now)).slice(0, 5);
  if (!q.data || (active.length === 0 && (!showRecent || recent.length === 0))) return null;

  return (
    <Card className={active.length > 0 ? "border-danger/40" : undefined}>
      <CardHeader
        icon={<ShieldAlert />}
        title={active.length > 0 ? `${active.length} live support session${active.length > 1 ? "s" : ""}` : "Recent support sessions"}
        description="Impersonation sessions are time-limited and audited in the tenant's own log."
      />
      <CardContent className="flex flex-col divide-y divide-line-subtle px-0 pb-1">
        {[...active, ...(showRecent ? recent : [])].map((s) => {
          const live = isActive(s, now);
          const mine = me.data?.user.id === s.admin.id;
          return (
            <div key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/admin/tenants/${s.workspaceId}`} className="truncate text-sm font-medium hover:underline">
                    {s.workspaceName}
                  </Link>
                  <Badge tone={s.mode === "write" ? "danger" : "neutral"} size="sm" icon={s.mode === "write" ? <PencilLine /> : <Eye />}>
                    {s.mode === "write" ? "Write" : "Read-only"}
                  </Badge>
                  {live ? (
                    <Badge tone="danger" size="sm" dot pulse>
                      Live · <span className="tabular">{countdown(s.expiresAt, now)}</span> left
                    </Badge>
                  ) : (
                    <Badge tone="outline" size="sm">
                      Ended {relative(s.endedAt, now)}
                    </Badge>
                  )}
                </div>
                <p className="truncate text-13 text-fg-secondary">
                  <span className="font-medium text-fg">{mine ? "You" : s.admin.name}</span> · {s.reason}
                  {s.ticketRef ? <span className="ms-1 font-mono text-11 text-fg-tertiary">({s.ticketRef})</span> : null}
                </p>
                <p className="text-11 text-fg-tertiary">Started {dateTime(s.startedAt)}</p>
              </div>
              {live ? (
                <div className="flex items-center gap-2">
                  {mine ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      rightIcon={<ArrowUpRight />}
                      onClick={() => {
                        document.cookie = `${WORKSPACE_COOKIE}=${s.workspaceId}; path=/; max-age=31536000; samesite=lax`;
                        window.location.assign("/home");
                      }}
                    >
                      Open app
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="danger"
                    leftIcon={<Square />}
                    loading={end.isPending && end.variables?.params.impersonationId === s.id}
                    onClick={() => end.mutate({ params: { impersonationId: s.id } })}
                  >
                    End
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
