import type { MessagingChannel, MessagingWindow } from "@ecom/contracts";
import { AppError } from "@ecom/shared";

/**
 * Meta messaging-window policy for human (agent) sends — research/03 §2, 04 §2, 05 §3, architecture §6.4.
 *
 * - Messenger / Instagram: free-form replies only within 24 h of the customer's last message.
 *   The HUMAN_AGENT 7-day tag is L2 (separate App Review), so in L1 a closed window is a hard stop.
 * - WhatsApp: free-form only inside the 24 h customer service window; outside it only an approved
 *   template may be sent (POST /conversations/:id/template-messages, which does not call this check).
 * - Private reply to a comment: exactly one, within 7 days of the comment (FB + IG).
 *
 * Pure functions (no I/O) so they are unit-testable and reusable by the worker.
 */

export const STANDARD_WINDOW_MS = 24 * 60 * 60 * 1000;
export const PRIVATE_REPLY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export type WindowClosedReason = "no_customer_message" | "window_expired";
/** What the UI should offer instead ("next legal action"). */
export type RequiredAction = "wait_for_customer" | "whatsapp_template";

export type SendDecision =
  | { allowed: true; window: MessagingWindow }
  | {
      allowed: false;
      code: "CHANNEL_WINDOW_CLOSED";
      reason: WindowClosedReason;
      requiredAction: RequiredAction;
      message: string;
      window: MessagingWindow;
    };

function toDate(v: Date | string | null | undefined): Date | null {
  if (v === null || v === undefined) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** The 24 h window as shown in the inbox (countdown chip). */
export function messagingWindow(lastCustomerMessageAt: Date | string | null | undefined, now: Date = new Date()): MessagingWindow {
  const last = toDate(lastCustomerMessageAt);
  if (!last) return { lastCustomerMessageAt: null, expiresAt: null, isOpen: false };
  const expiresAt = new Date(last.getTime() + STANDARD_WINDOW_MS);
  return { lastCustomerMessageAt: last.toISOString(), expiresAt: expiresAt.toISOString(), isOpen: now.getTime() < expiresAt.getTime() };
}

/** May a human agent send a free-form message on this channel right now? */
export function evaluateAgentSend(
  channel: MessagingChannel,
  lastCustomerMessageAt: Date | string | null | undefined,
  now: Date = new Date(),
): SendDecision {
  const window = messagingWindow(lastCustomerMessageAt, now);
  if (window.isOpen) return { allowed: true, window };

  const reason: WindowClosedReason = window.lastCustomerMessageAt ? "window_expired" : "no_customer_message";
  if (channel === "whatsapp") {
    return {
      allowed: false,
      code: "CHANNEL_WINDOW_CLOSED",
      reason,
      requiredAction: "whatsapp_template",
      message:
        reason === "window_expired"
          ? "The WhatsApp 24h customer service window has closed; only an approved template can be sent"
          : "The customer has not messaged this WhatsApp number yet; only an approved template can be sent",
      window,
    };
  }
  return {
    allowed: false,
    code: "CHANNEL_WINDOW_CLOSED",
    reason,
    requiredAction: "wait_for_customer",
    message:
      reason === "window_expired"
        ? `The ${channel} 24h messaging window has closed; wait for the customer to write again`
        : `The customer has not messaged on ${channel} yet; wait for the customer to write first`,
    window,
  };
}

/** Throws CHANNEL_WINDOW_CLOSED (409) with machine-readable details when the agent may not send. */
export function assertAgentCanSend(
  channel: MessagingChannel,
  lastCustomerMessageAt: Date | string | null | undefined,
  now: Date = new Date(),
): MessagingWindow {
  const d = evaluateAgentSend(channel, lastCustomerMessageAt, now);
  if (d.allowed) return d.window;
  throw new AppError(d.code, d.message, {
    details: {
      channel,
      reason: d.reason,
      requiredAction: d.requiredAction,
      lastCustomerMessageAt: d.window.lastCustomerMessageAt,
      expiredAt: d.window.expiresAt,
    },
  });
}

export type PrivateReplyDecision =
  | { allowed: true; expiresAt: string }
  | { allowed: false; reason: "already_sent" | "expired"; expiresAt: string };

/** One private reply per comment, within 7 days of the comment. */
export function evaluatePrivateReply(
  commentedAt: Date | string,
  alreadySent: boolean,
  now: Date = new Date(),
): PrivateReplyDecision {
  const at = toDate(commentedAt) ?? now;
  const expiresAt = new Date(at.getTime() + PRIVATE_REPLY_WINDOW_MS).toISOString();
  if (alreadySent) return { allowed: false, reason: "already_sent", expiresAt };
  if (now.getTime() >= at.getTime() + PRIVATE_REPLY_WINDOW_MS) return { allowed: false, reason: "expired", expiresAt };
  return { allowed: true, expiresAt };
}
