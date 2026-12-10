/**
 * Normalized inbound events produced by `parseMetaWebhook` / `ChannelAdapter.parseWebhook`.
 *
 * One raw webhook POST (webhook_events row) fans out into N normalized events. The inbound worker resolves
 * `(channel, accountId)` -> channel_connections row (and therefore the workspace), then processes each event
 * idempotently using `dedupeKey`.
 *
 * CONTRACT-REQUEST: these schemas describe the ingest -> worker boundary inside the backend only (they are
 * never sent to the web). If the worker agent wants them in @ecom/contracts, move this file there verbatim
 * as `packages/contracts/src/inbound.ts` and re-export from here.
 */
import { z } from "zod";
import { ChannelType, MessageContent, MessagingChannel, WaTemplateCategory, WaTemplateStatus, WebhookProvider } from "@ecom/contracts";

/** Where an outbound (echo) message was authored. Mirrors messages.origin. */
export const MessageOrigin = z.enum(["app", "page_inbox", "wa_business_app", "other_app"]);
export type MessageOrigin = z.infer<typeof MessageOrigin>;

const Base = z.object({
  provider: WebhookProvider,
  /** Item-level idempotency key (mid, wamid+status, comment id+verb...). Use with Redis SET NX / unique keys. */
  dedupeKey: z.string(),
  /** Provider timestamp (ISO, UTC). Sort by this, not arrival time. */
  occurredAt: z.iso.datetime({ offset: true }),
  /** Our connected account: Page id / IG professional account id / WA phone_number_id. */
  accountId: z.string(),
  /** WABA id for WhatsApp, else null. */
  parentAccountId: z.string().nullable(),
});

/** Media reference attached to a message. Meta CDN URLs expire; WhatsApp gives only a media id. */
export const MediaRef = z.object({
  /** Index into content.attachments. */
  index: z.int().min(0),
  kind: z.enum(["image", "audio", "video", "file", "sticker"]),
  /** Direct (expiring) CDN URL (Messenger / Instagram). */
  url: z.string().nullable(),
  /** WhatsApp media id: resolve with whatsappAdapter.resolveMedia(). */
  providerMediaId: z.string().nullable(),
  mimeType: z.string().nullable(),
  /** Voice note (WA audio.voice / IG audio) -> transcribe after rehost. */
  voice: z.boolean(),
});
export type MediaRef = z.infer<typeof MediaRef>;

export const InboundMessageEvent = Base.extend({
  kind: z.literal("message"),
  channel: MessagingChannel,
  /** Customer id on the channel (PSID / IGSID / wa_id). For echoes this is the RECIPIENT. */
  externalUserId: z.string(),
  externalMessageId: z.string(),
  /** inbound = from the customer; outbound = echo of a message the business sent (any client). */
  direction: z.enum(["inbound", "outbound"]),
  /** For outbound echoes. */
  origin: MessageOrigin.nullable(),
  /** App that sent the echo (Messenger/IG `app_id`). */
  appId: z.string().nullable(),
  content: MessageContent,
  media: z.array(MediaRef),
  /** Provider id of the message this one replies to (reply_to.mid / WA context.id). */
  replyToExternalId: z.string().nullable(),
  /** Display name when the payload carries it (WA contacts[].profile.name). */
  profileName: z.string().nullable(),
  username: z.string().nullable(),
  /** Ad / ig.me / m.me referral that started the thread. */
  referral: z
    .object({ source: z.string().nullable(), type: z.string().nullable(), ref: z.string().nullable(), adId: z.string().nullable() })
    .nullable(),
  /** Delivered on the standby channel: another app owns the thread; never reply automatically. */
  standby: z.boolean(),
  /** WhatsApp coexistence history sync (do not trigger AI / playbooks). */
  historical: z.boolean(),
  /** Story reply / mention (Instagram). */
  story: z.object({ id: z.string().nullable(), url: z.string().nullable(), mention: z.boolean() }).nullable(),
});
export type InboundMessageEvent = z.infer<typeof InboundMessageEvent>;

export const InboundStatusEvent = Base.extend({
  kind: z.literal("status"),
  channel: MessagingChannel,
  externalUserId: z.string(),
  /** Specific message (WA statuses, IG messaging_seen mid, Messenger delivery mids). */
  externalMessageIds: z.array(z.string()),
  /** Messenger read/delivery watermark: everything sent before this instant. */
  watermark: z.iso.datetime({ offset: true }).nullable(),
  status: z.enum(["sent", "delivered", "read", "failed"]),
  error: z.object({ code: z.string(), title: z.string().nullable() }).nullable(),
});
export type InboundStatusEvent = z.infer<typeof InboundStatusEvent>;

export const InboundReactionEvent = Base.extend({
  kind: z.literal("reaction"),
  channel: MessagingChannel,
  externalUserId: z.string(),
  externalMessageId: z.string(),
  action: z.enum(["react", "unreact"]),
  emoji: z.string().nullable(),
});
export type InboundReactionEvent = z.infer<typeof InboundReactionEvent>;

export const InboundCommentEvent = Base.extend({
  kind: z.literal("comment"),
  /** fb_comments (Page feed) | instagram (IG comments). */
  channel: z.enum(["fb_comments", "instagram"]),
  verb: z.enum(["add", "edit", "remove", "hide", "unhide"]),
  commentId: z.string(),
  parentCommentId: z.string().nullable(),
  postId: z.string(),
  authorId: z.string(),
  authorName: z.string(),
  text: z.string(),
  /** Authored by the account itself (our replies). */
  isOwn: z.boolean(),
  /** Live video comment (IG live_comments). */
  live: z.boolean(),
  permalink: z.string().nullable(),
  /** Photo / video URL when the comment has an attachment (FB). */
  attachmentUrl: z.string().nullable(),
  /** IG media_product_type (FEED, REELS, STORY, AD...). */
  mediaProductType: z.string().nullable(),
});
export type InboundCommentEvent = z.infer<typeof InboundCommentEvent>;

/** Account-level notifications (WA quality/tier/name changes, coexistence removal, deauthorization...). */
export const InboundAccountEvent = Base.extend({
  kind: z.literal("account"),
  channel: ChannelType,
  event: z.enum([
    "wa_quality_update",
    "wa_name_update",
    "wa_account_update",
    "wa_partner_removed",
    "wa_coexistence_state_sync",
    "messaging_handover",
    "optin",
  ]),
  externalUserId: z.string().nullable(),
  data: z.record(z.string(), z.unknown()),
});
export type InboundAccountEvent = z.infer<typeof InboundAccountEvent>;

/**
 * WhatsApp template lifecycle (message_template_status_update / message_template_quality_update /
 * template_category_update). accountId = parentAccountId = WABA id: route by `metaTemplateId`, not by phone number.
 */
export const InboundTemplateEvent = Base.extend({
  kind: z.literal("template"),
  channel: z.literal("whatsapp"),
  update: z.enum(["status", "quality", "category"]),
  metaTemplateId: z.string(),
  name: z.string().nullable(),
  language: z.string().nullable(),
  /** Normalized status (REINSTATED -> APPROVED); null when Meta sent a value we don't know. */
  status: WaTemplateStatus.nullable(),
  /** Raw Meta event value (e.g. "REINSTATED", "FLAGGED"). */
  rawStatus: z.string().nullable(),
  /** Rejection / pause reason; null for "NONE". */
  reason: z.string().nullable(),
  qualityRating: z.string().nullable(),
  previousQualityRating: z.string().nullable(),
  category: WaTemplateCategory.nullable(),
  previousCategory: z.string().nullable(),
});
export type InboundTemplateEvent = z.infer<typeof InboundTemplateEvent>;

export const NormalizedEvent = z.discriminatedUnion("kind", [
  InboundTemplateEvent,
  InboundMessageEvent,
  InboundStatusEvent,
  InboundReactionEvent,
  InboundCommentEvent,
  InboundAccountEvent,
]);
export type NormalizedEvent = z.infer<typeof NormalizedEvent>;

/** Result of parsing one raw webhook body. */
export interface ParsedWebhook {
  provider: z.infer<typeof WebhookProvider>;
  object: string;
  events: NormalizedEvent[];
  /** Items we recognised but intentionally ignore (counts per reason, for observability). */
  ignored: Record<string, number>;
}
