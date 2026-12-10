/**
 * What the worker needs from @ecom/channels (Meta adapters behind the ChannelAdapter interface).
 * The worker codes against this port; `channels.binding.ts` maps it onto the package's exports.
 */
import type { SyncedTemplate } from "@ecom/db";
import type { ChannelHealth, ChannelType, MessageContent, MessagingChannel, WaTemplateCategory, WaTemplateStatus } from "@ecom/contracts";

/** Decrypted connection handed to adapters. Never log `accessToken`. */
export interface ChannelConn {
  id: string;
  workspaceId: string;
  type: ChannelType;
  externalId: string;
  externalParentId: string | null;
  settings: Record<string, unknown>;
  accessToken: string;
}

/** Attachment as seen in a webhook: Meta CDN url (expiring), rehosted by media.rehost. */
export interface InboundAttachment {
  kind: "image" | "audio" | "video" | "file" | "sticker";
  sourceUrl: string | null;
  mimeType: string | null;
  fileName: string | null;
  sizeBytes: number | null;
}

/** One normalized item from a webhook payload. */
export type NormalizedEvent =
  | {
      kind: "message";
      channel: MessagingChannel;
      /** Page id / IG account id / WA phone_number_id: matches channel_connections.external_id. */
      accountExternalId: string;
      /** PSID / IGSID / wa_id of the customer (for echoes: the recipient). */
      customerExternalId: string;
      externalMessageId: string;
      timestamp: Date;
      /** Message sent by the business side (Page Inbox, another app, our own app, WA Business App). */
      isEcho: boolean;
      /** Echo of a message our own app sent (reconcile only; never pauses the AI). */
      echoIsOwn: boolean;
      /** page_inbox | wa_business_app | other_app | app (for echoes). */
      echoOrigin: string | null;
      /**
       * Record the message but never trigger automation (AI, welcome, unread): standby-channel deliveries (another
       * app owns the thread) and WhatsApp coexistence history sync.
       */
      suppressAutomation: boolean;
      /** Text-or-structured content; attachments carry mediaAssetId=null until rehosted. */
      content: MessageContent;
      text: string | null;
      attachments: InboundAttachment[];
      /** Profile hints contained in the payload (WA contacts[].profile.name). */
      profile: { name: string | null; username: string | null; avatarUrl: string | null } | null;
      replyToExternalId: string | null;
      /** Quick reply / postback payload when the customer tapped a button. */
      postbackPayload: string | null;
    }
  | {
      kind: "status";
      channel: MessagingChannel;
      accountExternalId: string;
      customerExternalId: string | null;
      /** Specific messages (WA statuses, IG reads by mid, Messenger delivery mids). */
      externalMessageIds: string[];
      /** Messenger delivery/read watermark: everything sent up to this time. */
      watermark: Date | null;
      status: "sent" | "delivered" | "read" | "failed";
      timestamp: Date;
      error: { code: string; message: string } | null;
    }
  | {
      kind: "comment";
      channel: "fb_comments" | "instagram";
      accountExternalId: string;
      verb: "add" | "edited" | "remove" | "hide" | "unhide";
      commentExternalId: string;
      parentExternalId: string | null;
      postExternalId: string;
      postPermalink: string | null;
      postPreview: string | null;
      postThumbnailUrl: string | null;
      authorExternalId: string;
      authorName: string;
      text: string;
      createdAt: Date;
      /** Authored by the page / IG account itself. */
      isOwn: boolean;
    }
  | {
      /** WhatsApp template status / quality / category change (routed by Meta template id, not by phone number). */
      kind: "template";
      channel: "whatsapp";
      /** WABA id. */
      accountExternalId: string;
      metaTemplateId: string;
      name: string | null;
      language: string | null;
      update: "status" | "quality" | "category";
      status: WaTemplateStatus | null;
      rawStatus: string | null;
      reason: string | null;
      qualityRating: string | null;
      category: WaTemplateCategory | null;
      timestamp: Date;
    }
  | { kind: "ignored"; reason: string };

export interface SendRequest {
  /** Customer id (PSID/IGSID/wa_id). */
  recipientExternalId: string;
  content: MessageContent;
  /** Messenger/IG message tag (HUMAN_AGENT outside 24h). */
  tag: "HUMAN_AGENT" | null;
  /** Signed URLs for rehosted attachments, by mediaAssetId. */
  mediaUrls: Record<string, string>;
}

export interface SendResult {
  externalId: string;
}

export type ChannelErrorKind =
  /** Rate limited: retry later; pause the destination for retryAfterMs. */
  | "throttled"
  /** Token invalid / permission revoked: channel needs re-auth. Not retryable. */
  | "auth"
  /** Outside the messaging window / recipient unavailable. Not retryable. */
  | "policy"
  /** Bad request / unsupported content. Not retryable. */
  | "invalid"
  /** Transient (5xx, connection refused before the request was sent). Retryable. */
  | "transient"
  /** Timeout / reset after the request may have reached Meta: outcome unknown. Never retried blindly. */
  | "ambiguous";

export class ChannelSendError extends Error {
  constructor(
    readonly kind: ChannelErrorKind,
    readonly code: string,
    message: string,
    readonly retryAfterMs: number | null = null,
  ) {
    super(message);
    this.name = "ChannelSendError";
  }
  get retryable(): boolean {
    return this.kind === "throttled" || this.kind === "transient";
  }
}

export interface UserProfile {
  name: string | null;
  username: string | null;
  avatarUrl: string | null;
}

export interface ChannelsPort {
  normalizeWebhook(provider: "meta_page" | "meta_instagram" | "meta_whatsapp", body: unknown): NormalizedEvent[];
  send(conn: ChannelConn, req: SendRequest): Promise<SendResult>;
  sendTyping(conn: ChannelConn, recipientExternalId: string, on: boolean): Promise<void>;
  replyToComment(conn: ChannelConn, commentExternalId: string, text: string): Promise<SendResult>;
  /** Private reply (DM) to a commenter. recipientExternalId = PSID/IGSID when the API returns it. */
  sendPrivateReply(conn: ChannelConn, commentExternalId: string, text: string): Promise<SendResult & { recipientExternalId: string | null }>;
  hideComment(conn: ChannelConn, commentExternalId: string, hidden: boolean): Promise<void>;
  getUserProfile(conn: ChannelConn, externalUserId: string): Promise<UserProfile | null>;
  /** Full health check; re-subscribes webhooks when the subscription is missing. Never throws for Meta errors. */
  checkHealth(conn: ChannelConn, info: HealthInfo): Promise<HealthOutcome>;
  /**
   * Downloads inbound media. Messenger/IG CDN urls are public but expiring; WhatsApp media needs the token
   * (media id -> url -> authorized download). Throws ChannelSendError("invalid", "media_expired") on 403/404/410.
   */
  downloadMedia(conn: ChannelConn | null, sourceUrl: string, maxBytes: number): Promise<{ body: Buffer; mimeType: string | null }>;
  /** Every message template of a WhatsApp connection's WABA (scheduled sync). Throws ChannelSendError. */
  listWhatsAppTemplates(conn: ChannelConn): Promise<SyncedTemplate[]>;
}

export interface HealthInfo {
  scopes: string[];
  tokenExpiresAt: Date | null;
  lastEventAt: Date | null;
  lastErrorAt: Date | null;
  lastError: string | null;
  /** Which features share the subscription (a Page's fields cover both messenger and fb_comments). */
  features: { messaging: boolean; comments: boolean };
}

export interface HealthOutcome {
  health: ChannelHealth;
  /** null = undetermined (temporary error). */
  tokenValid: boolean | null;
  webhookSubscribed: boolean | null;
  resubscribed: boolean;
  tokenExpiresAt: Date | null;
  /** Instagram long-lived token was refreshed: persist it (encrypted). */
  refreshedToken: { accessToken: string; expiresAt: Date | null } | null;
  /** WhatsApp phone details to persist into settings. */
  whatsappPhone: Record<string, unknown> | null;
}
