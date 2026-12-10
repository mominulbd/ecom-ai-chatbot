import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type * as React from "react";
import { AppShell } from "@/components/shell/app-shell";
import { getMe, resolveWorkspaceId } from "@/lib/api-server";
import { COOKIES, PATHNAME_HEADER } from "@/lib/constants";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [me, h, store] = await Promise.all([getMe(), headers(), cookies()]);
  const path = h.get(PATHNAME_HEADER) ?? "/home";

  if (!me) redirect(`/login?next=${encodeURIComponent(path)}&expired=1`);
  if (me.workspaces.length === 0 && !me.impersonation) redirect("/onboarding");

  const workspaceId = await resolveWorkspaceId(me);
  const collapsed = store.get(COOKIES.sidebar)?.value === "collapsed";

  return (
    <AppShell me={me} workspaceId={workspaceId} initialCollapsed={collapsed}>
      {children}
    </AppShell>
  );
}
