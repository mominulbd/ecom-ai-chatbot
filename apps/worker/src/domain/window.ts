/**
 * Meta messaging-window policy (research/10 §6.4; research/03 §2, research/04, research/05).
 * Pure functions: consulted by every outbound send (agent, AI, playbook).
 *
 * - Messenger / Instagram: free-form messages within 24h of the customer's last message. A human agent may reply up
 *   to 7 days with the HUMAN_AGENT tag. AI and automation never use the tag.
 * - WhatsApp: free-form only within 24h; outside it only approved templates (`template: true` is always allowed).
 * - Comment private reply: exactly one DM per comment, within 7 days of the comment.
 * - Comment public reply: no window.
 */
import type { ChannelType, SenderType } from "@ecom/contracts";

export const HOUR_MS = 3_600_000;
export const STANDARD_WINDOW_MS = 24 * HOUR_MS;
export const HUMAN_AGENT_WINDOW_MS = 7 * 24 * HOUR_MS;
export const PRIVATE_REPLY_WINDOW_MS = 7 * 24 * HOUR_MS;

export type SendKind = "dm" | "comment_public_reply" | "comment_private_reply";

export type WindowDenyReason =
  | "no_customer_message"
  | "window_closed"
  | "template_required"
  | "private_reply_expired"
  | "private_reply_already_sent"
  | "unsupported_channel";

export type WindowDecision =
  | { allowed: true; tag: "HUMAN_AGENT" | null; expiresAt: Date | null }
  | { allowed: false; reason: WindowDenyReason; expiresAt: Date | null };

export interface WindowInput {
  channel: ChannelType;
  kind: SendKind;
  senderType: SenderType;
  lastCustomerMessageAt: Date | null;
  now?: Date;
  /** For comment private replies. */
  commentedAt?: Date | null;
  privateReplyAlreadySent?: boolean;
  /** An approved WhatsApp template (content.type "template"). */
  template?: boolean;
}

export function windowExpiresAt(lastCustomerMessageAt: Date | null): Date | null {
  return lastCustomerMessageAt ? new Date(lastCustomerMessageAt.getTime() + STANDARD_WINDOW_MS) : null;
}

export function isWindowOpen(lastCustomerMessageAt: Date | null, now: Date = new Date()): boolean {
  const exp = windowExpiresAt(lastCustomerMessageAt);
  return exp !== null && now.getTime() < exp.getTime();
}

export function evaluateWindow(input: WindowInput): WindowDecision {
  const now = input.now ?? new Date();

  if (input.kind === "comment_public_reply") {
    if (input.channel !== "fb_comments" && input.channel !== "instagram") return { allowed: false, reason: "unsupported_channel", expiresAt: null };
    return { allowed: true, tag: null, expiresAt: null };
  }

  if (input.kind === "comment_private_reply") {
    if (input.channel !== "fb_comments" && input.channel !== "instagram") return { allowed: false, reason: "unsupported_channel", expiresAt: null };
    if (input.privateReplyAlreadySent) return { allowed: false, reason: "private_reply_already_sent", expiresAt: null };
    const commentedAt = input.commentedAt ?? null;
    const expiresAt = commentedAt ? new Date(commentedAt.getTime() + PRIVATE_REPLY_WINDOW_MS) : null;
    if (!expiresAt || now.getTime() >= expiresAt.getTime()) return { allowed: false, reason: "private_reply_expired", expiresAt };
    return { allowed: true, tag: null, expiresAt };
  }

  // Direct messages.
  if (input.channel === "fb_comments") return { allowed: false, reason: "unsupported_channel", expiresAt: null };
  // Approved WhatsApp templates are the one thing allowed outside (or before) the customer service window.
  if (input.template) {
    return input.channel === "whatsapp" ? { allowed: true, tag: null, expiresAt: null } : { allowed: false, reason: "unsupported_channel", expiresAt: null };
  }
  const last = input.lastCustomerMessageAt;
  if (!last) return { allowed: false, reason: "no_customer_message", expiresAt: null };
  const elapsed = now.getTime() - last.getTime();
  const standardExpiry = new Date(last.getTime() + STANDARD_WINDOW_MS);

  if (elapsed < STANDARD_WINDOW_MS) return { allowed: true, tag: null, expiresAt: standardExpiry };

  if (input.channel === "whatsapp") return { allowed: false, reason: "template_required", expiresAt: standardExpiry };

  // Messenger / Instagram: human agents only, with the HUMAN_AGENT tag, up to 7 days.
  if (input.senderType === "agent" && elapsed < HUMAN_AGENT_WINDOW_MS) {
    return { allowed: true, tag: "HUMAN_AGENT", expiresAt: new Date(last.getTime() + HUMAN_AGENT_WINDOW_MS) };
  }
  return { allowed: false, reason: "window_closed", expiresAt: standardExpiry };
}
