import { and, channelConnections, eq, inArray, members, or, type Tx } from "@ecom/db";
import { uuidv7 } from "@ecom/shared";
import type { Outbox } from "../lib/realtime.js";

export type NotificationKind = "assigned" | "handoff" | "channel_broken" | "order_created" | "invite_accepted";

/**
 * Personal notifications (user:{id}). Recipients: the assignee when there is one, otherwise owners/admins plus agents
 * who are online. members is not RLS-protected, so the workspace filter here is the access control.
 */
export async function notifyMembers(
  tx: Tx,
  outbox: Outbox,
  workspaceId: string,
  n: { kind: NotificationKind; titleKey: string; params: Record<string, string>; href: string | null; assigneeUserId?: string | null; adminsOnly?: boolean },
): Promise<number> {
  let userIds: string[];
  if (n.assigneeUserId) {
    userIds = [n.assigneeUserId];
  } else {
    const rows = await tx
      .select({ userId: members.userId })
      .from(members)
      .where(
        and(
          eq(members.workspaceId, workspaceId),
          n.adminsOnly
            ? inArray(members.role, ["owner", "admin"])
            : or(inArray(members.role, ["owner", "admin"]), eq(members.availability, "online")),
        ),
      );
    userIds = [...new Set(rows.map((r) => r.userId))];
  }
  for (const userId of userIds) {
    outbox.user(userId, {
      type: "notification",
      payload: { id: uuidv7(), kind: n.kind, workspaceId, titleKey: n.titleKey, params: n.params, href: n.href },
    });
  }
  return userIds.length;
}

/** Token revoked / expired: flag the channel and tell the admins (once, on the transition). */
export async function markChannelNeedsReauth(tx: Tx, outbox: Outbox, workspaceId: string, connectionId: string, error: string): Promise<void> {
  const [row] = await tx
    .update(channelConnections)
    .set({ status: "needs_reauth", lastError: error.slice(0, 500), lastErrorAt: new Date(), updatedAt: new Date() })
    .where(and(eq(channelConnections.workspaceId, workspaceId), eq(channelConnections.id, connectionId), eq(channelConnections.status, "active")))
    .returning({ id: channelConnections.id, name: channelConnections.name });
  if (!row) return;
  await notifyMembers(tx, outbox, workspaceId, {
    kind: "channel_broken",
    titleKey: "notifications.channelBroken",
    params: { channelName: row.name },
    href: "/channels",
    adminsOnly: true,
  });
}
