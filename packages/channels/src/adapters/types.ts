import type { ChannelType, MessageContent, QuickReply } from "@ecom/contracts";
import type { NormalizedEvent } from "../events.js";
import type { TextLimit } from "../format.js";
import type { ParseOptions } from "../webhook.js";

/** Decrypted credentials of one channel_connections row. */
export interface ChannelCredentials {
  /** Page token (messenger, fb_comments) / IG user token (instagram) / business token (whatsapp). */
  accessToken: string;
  /** channel_connections.external_id: Page id / IG professional account id / WA phone_number_id. */
  externalId: string;
  /** channel_connections.external_parent_id: WABA id for WhatsApp. */
  externalParentId?: string | null;
}

/** The customer on the channel: PSID / IGSID / wa_id. */
export interface Recipient {
  id: string;
}

export interface SendOptions {
  /**
   * Messenger / Instagram HUMAN_AGENT tag: a human agent replying 24h..7d after the customer's last message.
   * Never set it for AI or automated sends (Meta policy).
   */
  humanAgentTag?: boolean;
  /** Provider id of the message being replied to (IG reply_to / WA context). */
  replyToExternalId?: string | null;
  /** Language for prices in product cards (digits follow it). Default "bn". */
  locale?: "bn" | "en";
  /** Labels used when rendering structured content (product cards). Already localized by the caller. */
  labels?: { order?: string; details?: string; choose?: string };
}

export interface SendResult {
  /** One id per platform message sent (long texts are split into several). */
  externalMessageIds: string[];
  recipientId: string | null;
}

export interface ProfileResult {
  name: string | null;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  pictureUrl: string | null;
  /** Channel-specific extras (IG follower flags...). */
  extra: Record<string, unknown>;
}

export interface CommentReplyResult {
  externalId: string;
}

export interface ResolvedMedia {
  url: string;
  mimeType: string | null;
  sizeBytes: number | null;
  sha256: string | null;
}

export interface AdapterCapabilities {
  messaging: boolean;
  comments: boolean;
  typing: boolean;
  markSeen: boolean;
  quickReplies: boolean;
  profile: boolean;
}

/**
 * One adapter per channel type. Methods a channel doesn't support throw MetaApiError(kind "unsupported");
 * check `capabilities` first. All methods throw MetaApiError on API failures (see errors.ts for kinds).
 */
export interface ChannelAdapter {
  readonly type: ChannelType;
  readonly capabilities: AdapterCapabilities;
  readonly textLimit: TextLimit;

  /** Normalizes a raw webhook body, returning only events for this channel type. */
  parseWebhook(body: unknown, opts?: ParseOptions): NormalizedEvent[];

  sendText(cred: ChannelCredentials, to: Recipient, text: string, opts?: SendOptions): Promise<SendResult>;
  sendImage(cred: ChannelCredentials, to: Recipient, imageUrl: string, opts?: SendOptions & { caption?: string | null }): Promise<SendResult>;
  sendQuickReplies(cred: ChannelCredentials, to: Recipient, text: string, replies: QuickReply[], opts?: SendOptions): Promise<SendResult>;
  /** Renders channel-agnostic MessageContent to the platform format and sends it (the "ChannelFormatter"). */
  sendContent(cred: ChannelCredentials, to: Recipient, content: MessageContent, opts?: SendOptions): Promise<SendResult>;

  /** Marks the conversation read. WhatsApp needs the inbound message id (`messageId`). */
  markSeen(cred: ChannelCredentials, to: Recipient, opts?: { messageId?: string | null }): Promise<void>;
  /** Typing indicator. WhatsApp shows it only together with a read receipt for `messageId`. */
  typing(cred: ChannelCredentials, to: Recipient, on: boolean, opts?: { messageId?: string | null }): Promise<void>;

  /** Public reply under a comment. */
  replyToComment(cred: ChannelCredentials, commentId: string, text: string): Promise<CommentReplyResult>;
  /** Private reply: one DM to the commenter, within 7 days of the comment. */
  privateReply(cred: ChannelCredentials, commentId: string, text: string): Promise<SendResult>;
  hideComment(cred: ChannelCredentials, commentId: string, hidden: boolean): Promise<void>;

  /** Customer profile (name, picture). Returns null when the channel has no profile API (WhatsApp). */
  fetchProfile(cred: ChannelCredentials, userId: string): Promise<ProfileResult | null>;
}

/** Postback payload used for product-card "Order" buttons. Parse with parseProductPayload(). */
export const PRODUCT_PAYLOAD_PREFIX = "PRODUCT:";

export function productPayload(productId: string, variantId: string | null): string {
  return `${PRODUCT_PAYLOAD_PREFIX}${productId}:${variantId ?? ""}`;
}

export function parseProductPayload(payload: string): { productId: string; variantId: string | null } | null {
  if (!payload.startsWith(PRODUCT_PAYLOAD_PREFIX)) return null;
  const [productId, variantId] = payload.slice(PRODUCT_PAYLOAD_PREFIX.length).split(":");
  if (!productId) return null;
  return { productId, variantId: variantId ? variantId : null };
}
