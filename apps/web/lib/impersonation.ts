import type { MeResponse, WorkspaceMembershipSummary } from "@ecom/contracts";

/**
 * During a support session the platform admin is usually not a member of the tenant workspace, so it is not in
 * `me.workspaces`. This builds a membership summary for it, so the shell and `can()` checks work. The API lets the
 * admin in as `owner` (read-only mode is enforced server-side: every non-GET fails with IMPERSONATION_READ_ONLY).
 */
export function impersonatedWorkspace(me: MeResponse): WorkspaceMembershipSummary | null {
  const imp = me.impersonation;
  if (!imp) return null;
  const member = me.workspaces.find((w) => w.workspaceId === imp.workspaceId);
  if (member) return member;
  return { workspaceId: imp.workspaceId, name: imp.workspaceName, slug: "", logoUrl: null, role: "owner", status: "active" };
}

/** `me.workspaces` plus the impersonated workspace when the admin is not a member of it. */
export function workspacesWithImpersonation(me: MeResponse): WorkspaceMembershipSummary[] {
  const imp = impersonatedWorkspace(me);
  if (!imp || me.workspaces.some((w) => w.workspaceId === imp.workspaceId)) return me.workspaces;
  return [imp, ...me.workspaces];
}
