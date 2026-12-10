import type { MemberRole } from "@ecom/contracts";
import type { BadgeTone } from "@/components/ui/badge";

/** Role badge colours: indigo for the owner, neutral otherwise (no red/green decoration). */
export const ROLE_TONE: Record<MemberRole, BadgeTone> = {
  owner: "solid",
  admin: "brand",
  agent: "neutral",
};

export const AVAILABILITY_TONE = {
  online: "success",
  away: "warning",
  offline: "neutral",
} as const satisfies Record<"online" | "away" | "offline", BadgeTone>;

/** Absolute accept-invite URL (apps/web /invite/[id]). */
export function inviteUrl(invitationId: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/invite/${invitationId}`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for older Android WebViews without the async clipboard API.
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  }
}

/** Whether `actor` may change/remove a member with role `target` (mirrors the API rules). */
export function canManage(actor: MemberRole | null, target: MemberRole): boolean {
  if (!actor || target === "owner") return false;
  if (actor === "owner") return true;
  return actor === "admin" && target === "agent";
}
