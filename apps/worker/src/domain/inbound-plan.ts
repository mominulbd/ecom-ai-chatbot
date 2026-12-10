/**
 * Pure decision logic for inbound processing. The DB layer (processors/inbound.ts) performs the idempotent writes
 * (message insert ON CONFLICT DO NOTHING on (channel_connection_id, external_id)) and then asks this module which
 * side effects to run. A duplicate delivery (insert returned nothing) yields NO side effects, which is what makes
 * replays and Meta redeliveries harmless.
 */
import type { AiMode, ConversationStatus, DeliveryStatus } from "@ecom/contracts";
import { AI_DEBOUNCE_MS } from "../lib/queues.js";

/** Extra delay for the AI turn when the welcome playbook fires first, so the welcome lands before the AI reply. */
export const WELCOME_AI_EXTRA_DELAY_MS = 2_500;

export interface InboundPlanInput {
  /** True when this delivery inserted a new message row; false = duplicate (already processed). */
  inserted: boolean;
  isEcho: boolean;
  /** Echo of a message our own app sent (matched by app id). */
  echoIsOwnApp: boolean;
  /** Standby delivery (another app owns the thread) or WA history sync: store only, never automate. */
  suppressAutomation?: boolean;
  /** The message is a deterministic order postback (confirm/cancel) handled without the AI. */
  handledPostback?: boolean;
  timestamp: Date;
  hasText: boolean;
  hasAudio: boolean;
  hasRemoteMedia: boolean;
  conversation: {
    isNew: boolean;
    status: ConversationStatus;
    aiMode: AiMode;
    lastCustomerMessageAt: Date | null;
  };
  /** First message ever from this contact identity (drives the welcome playbook). */
  identityIsNew: boolean;
  ai: {
    workspaceActive: boolean;
    settingsEnabled: boolean;
    /** ai_settings.channels[channel] AND channel_connections.ai_enabled. */
    channelEnabled: boolean;
    voiceNotesEnabled: boolean;
  };
  welcome: {
    enabled: boolean;
    channelIncluded: boolean;
    aiContinues: boolean;
  };
}

export interface InboundPlan {
  duplicate: boolean;
  /** Our own send echoed back: only reconcile the stored message (no new row, no AI pause). */
  reconcileOwnEcho: boolean;
  bumpUnread: boolean;
  /** New value for conversations.last_customer_message_at (null = leave unchanged). */
  lastCustomerMessageAt: Date | null;
  /** Move a pending/waiting conversation back to open. */
  reopen: boolean;
  /** Admin replied from Meta (Page Inbox / WA Business App): pause the AI. */
  pauseAi: { reason: "echo" } | null;
  runWelcome: boolean;
  aiReply: { delayMs: number } | null;
  /** AI waits for the voice-note transcript (media.rehost enqueues the turn). */
  aiAfterTranscription: boolean;
  rehostMedia: boolean;
  transcribe: boolean;
  countMessageIn: boolean;
  countMessageOut: boolean;
}

const NOTHING: InboundPlan = {
  duplicate: false,
  reconcileOwnEcho: false,
  bumpUnread: false,
  lastCustomerMessageAt: null,
  reopen: false,
  pauseAi: null,
  runWelcome: false,
  aiReply: null,
  aiAfterTranscription: false,
  rehostMedia: false,
  transcribe: false,
  countMessageIn: false,
  countMessageOut: false,
};

export function planInboundMessage(input: InboundPlanInput): InboundPlan {
  if (input.isEcho && input.echoIsOwnApp) {
    return { ...NOTHING, reconcileOwnEcho: true };
  }
  if (!input.inserted) {
    return { ...NOTHING, duplicate: true };
  }

  if (input.isEcho) {
    // A human answered from Meta's own tools: stop the AI from talking over them.
    return {
      ...NOTHING,
      pauseAi: input.conversation.aiMode === "ai" ? { reason: "echo" } : null,
      rehostMedia: input.hasRemoteMedia,
      countMessageOut: true,
    };
  }

  const last = input.conversation.lastCustomerMessageAt;
  const newer = !last || input.timestamp.getTime() > last.getTime();

  if (input.suppressAutomation) {
    return {
      ...NOTHING,
      lastCustomerMessageAt: newer ? input.timestamp : null,
      rehostMedia: input.hasRemoteMedia,
      countMessageIn: true,
    };
  }

  const aiAllowed =
    input.conversation.aiMode === "ai" && input.ai.workspaceActive && input.ai.settingsEnabled && input.ai.channelEnabled;

  const runWelcome = input.identityIsNew && input.welcome.enabled && input.welcome.channelIncluded;
  const transcribe = input.hasAudio && input.ai.voiceNotesEnabled;

  let aiReply: InboundPlan["aiReply"] = null;
  let aiAfterTranscription = false;
  if (aiAllowed && !input.handledPostback && !(runWelcome && !input.welcome.aiContinues)) {
    if (transcribe && !input.hasText) {
      aiAfterTranscription = true;
    } else {
      aiReply = { delayMs: AI_DEBOUNCE_MS + (runWelcome ? WELCOME_AI_EXTRA_DELAY_MS : 0) };
    }
  }

  return {
    ...NOTHING,
    bumpUnread: true,
    lastCustomerMessageAt: newer ? input.timestamp : null,
    reopen: input.conversation.status === "pending",
    runWelcome,
    aiReply,
    aiAfterTranscription,
    rehostMedia: input.hasRemoteMedia,
    transcribe,
    countMessageIn: true,
  };
}

/* ------------------------------ delivery statuses ------------------------------ */

const STATUS_RANK: Record<DeliveryStatus, number> = {
  pending: 0,
  queued: 1,
  unknown: 2,
  sent: 3,
  delivered: 4,
  read: 5,
  failed: -1,
};

/**
 * Monotonic delivery-status upsert: late or duplicate status webhooks never regress state.
 * Returns the status to store, or null when nothing changes.
 * - delivered/read/sent only move forward
 * - failed applies only before the message was delivered
 * - a later success (delivered/read) overrides an earlier failed/unknown (Meta reconciled it)
 */
export function nextDeliveryStatus(current: DeliveryStatus, incoming: "sent" | "delivered" | "read" | "failed"): DeliveryStatus | null {
  if (incoming === "failed") {
    return current === "delivered" || current === "read" || current === "failed" ? null : "failed";
  }
  if (current === "failed") return incoming === "sent" ? null : incoming;
  return STATUS_RANK[incoming] > STATUS_RANK[current] ? incoming : null;
}

/** Comment verbs: which ones create/update a row vs. remove it. */
export type CommentAction = "upsert" | "own_reply" | "update_text" | "delete" | "hide" | "unhide" | "ignore";

/**
 * Comment verbs -> action. A page-authored "add" is a reply by the business (our playbook or an admin in Meta's UI):
 * it marks the parent comment as answered instead of creating a customer comment.
 */
export function commentAction(verb: "add" | "edited" | "remove" | "hide" | "unhide", isOwn: boolean): CommentAction {
  switch (verb) {
    case "add":
      return isOwn ? "own_reply" : "upsert";
    case "edited":
      return isOwn ? "ignore" : "update_text";
    case "remove":
      return "delete";
    case "hide":
      return "hide";
    case "unhide":
      return "unhide";
  }
}
