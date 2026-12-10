"use client";

import type { ImpersonationInfo } from "@ecom/contracts";
import { Eye, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { useFormat } from "@/hooks/use-format";
import { cn } from "@/lib/utils";

/**
 * Persistent support-impersonation banner (red = danger semantics, required by the admin spec).
 * "End session" opens the tenant page in the admin console, which owns the end-impersonation action.
 */
export function ImpersonationBanner({ info }: { info: ImpersonationInfo }) {
  const t = useTranslations("common.impersonation");
  const fmt = useFormat();
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = new Date(info.expiresAt).getTime() - now;
  const expiring = left < 5 * 60_000;

  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-2 text-13 font-medium text-white",
        expiring ? "bg-amber-600" : "bg-red-600",
      )}
    >
      <span className="inline-flex items-center gap-2">
        <ShieldAlert className="size-4" />
        {t("banner", { workspace: info.workspaceName })}
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2 py-0.5 text-xs">
        <Eye className="size-3.5" />
        {info.mode === "read_only" ? t("readOnly") : t("write")}
      </span>
      <span className="tabular">{t("timeLeft", { time: fmt.duration(Math.max(0, left), { withSeconds: true }) })}</span>
      <Link href={`/admin/tenants/${info.workspaceId}`} className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50">
        {t("end")}
      </Link>
    </div>
  );
}
