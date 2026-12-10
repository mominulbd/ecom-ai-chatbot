"use client";

/**
 * Session + workspace context for the merchant app.
 * Seeded by the (app) server layout with `GET /me`, kept fresh by React Query.
 *
 *   const { me, workspace, role, can, switchWorkspace } = useSession();
 *   if (can("owner", "admin")) …
 */
import type { MeResponse, MemberRole, WorkspaceMembershipSummary } from "@ecom/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import * as React from "react";
import { WORKSPACE_COOKIE, api, setApiWorkspace } from "./api";
import { useApiQuery } from "./query";
import { workspacesWithImpersonation } from "./impersonation";

interface SessionContextValue {
  me: MeResponse;
  workspace: WorkspaceMembershipSummary | null;
  workspaceId: string | null;
  role: MemberRole | null;
  /** True when the current member has one of the given roles. */
  can: (...roles: MemberRole[]) => boolean;
  isPlatformAdmin: boolean;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  switching: boolean;
}

const SessionContext = React.createContext<SessionContextValue | null>(null);

function writeWorkspaceCookie(id: string) {
  document.cookie = `${WORKSPACE_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
}

export function SessionProvider({
  initialMe,
  initialWorkspaceId,
  children,
}: {
  initialMe: MeResponse;
  initialWorkspaceId: string | null;
  children: React.ReactNode;
}) {
  const qc = useQueryClient();
  const router = useRouter();
  const [workspaceId, setWorkspaceId] = React.useState<string | null>(initialWorkspaceId);
  const [switching, startTransition] = React.useTransition();

  // Set synchronously so the very first queries of child components carry the header.
  if (typeof window !== "undefined") setApiWorkspace(workspaceId);

  React.useEffect(() => {
    setApiWorkspace(workspaceId);
    if (workspaceId) writeWorkspaceCookie(workspaceId);
  }, [workspaceId]);

  const meQuery = useApiQuery("me", undefined, { initialData: initialMe, staleTime: 60_000 });
  const me = meQuery.data ?? initialMe;

  const workspace = React.useMemo(
    () => workspacesWithImpersonation(me).find((w) => w.workspaceId === workspaceId) ?? null,
    [me, workspaceId],
  );
  const role = workspace?.role ?? null;

  const can = React.useCallback((...roles: MemberRole[]) => (role ? roles.includes(role) : false), [role]);

  const switchWorkspace = React.useCallback(
    async (id: string) => {
      if (id === workspaceId) return;
      setApiWorkspace(id);
      writeWorkspaceCookie(id);
      setWorkspaceId(id);
      // Persist server-side so other devices / server components agree (best effort).
      await api.call("setActiveWorkspace", { body: { workspaceId: id } }).catch(() => undefined);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
      startTransition(() => router.refresh());
    },
    [qc, router, workspaceId],
  );

  const value = React.useMemo<SessionContextValue>(
    () => ({ me, workspace, workspaceId, role, can, isPlatformAdmin: me.platform !== null, switchWorkspace, switching }),
    [me, workspace, workspaceId, role, can, switchWorkspace, switching],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = React.useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside <SessionProvider> (the (app) layout)");
  return ctx;
}

/** Like useSession but returns null outside the app shell (shared components). */
export function useOptionalSession(): SessionContextValue | null {
  return React.useContext(SessionContext);
}
