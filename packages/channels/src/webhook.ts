/**
 * Meta webhook payload normalization (pure functions, no I/O).
 *
 *   object "page"                       -> Messenger messaging/standby (messenger) + feed comments (fb_comments)
 *   object "instagram"                  -> IG Login messaging (instagram) + comments / live_comments (instagram)
 *   object "whatsapp_business_account"  -> messages, statuses, coexistence echoes/history, account updates
 *
 * Unknown shapes never throw: they are counted in `ignored` so new Meta fields don't break ingestion.
 */
import { sha256Hex } from "@ecom/shared/crypto";
import { normalizeRejectedReason, normalizeTemplateCategory, normalizeTemplateStatus } from "./templates.js";
import type { Attachment, MessageContent, MessagingChannel, WebhookProvider } from "@ecom/contracts";
import type {
  InboundAccountEvent,
  InboundCommentEvent,
  InboundMessageEvent,
  InboundReactionEvent,
  InboundStatusEvent,
  InboundTemplateEvent,
  MediaRef,
  MessageOrigin,
  NormalizedEvent,
  ParsedWebhook,
} from "./events.js";

export interface ParseOptions {
  /** Our Meta app id: echoes with this app_id are our own sends (origin "app"). */
  appId?: string | undefined;
  /** Our Instagram app id (IG Login echoes). */
  instagramAppId?: string | undefined;
}

/** Webhook `object` -> webhook_events.provider. Returns null for objects we don't handle. */
export function providerForObject(object: unknown): WebhookProvider | null {
  switch (object) {
    case "page":
      return "meta_page";
    case "instagram":
      return "meta_instagram";
    case "whatsapp_business_account":
      return "meta_whatsapp";
    default:
      return null;
  }
}

/* --------------------------------- helpers --------------------------------- */

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}
function str(v: unknown): string | null {
  if (typeof v === "string") return v;
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return null;
}
function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

/** Accepts seconds or milliseconds epoch (number or numeric string) or ISO strings. */
export function toIso(value: unknown, fallback: Date = new Date()): string {
  const n = num(value);
  if (n !== null) {
    const ms = n < 1e12 ? n * 1000 : n;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  if (typeof value === "string") {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return fallback.toISOString();
}

function bump(ignored: Record<string, number>, reason: string): void {
  ignored[reason] = (ignored[reason] ?? 0) + 1;
}

function attachment(kind: Attachment["kind"], url: string | null, mimeType: string | null = null, fileName: string | null = null): Attachment {
  return { kind, mediaAssetId: null, url, mimeType, fileName, sizeBytes: null, durationSec: null };
}

/** Facebook "Page Inbox" app ids that echo human replies typed in Meta Business Suite / Page inbox. */
const PAGE_INBOX_APP_IDS = new Set(["263902037430900"]);

function echoOrigin(appId: string | null, opts: ParseOptions): MessageOrigin {
  if (appId && (appId === opts.appId || appId === opts.instagramAppId)) return "app";
  if (!appId || PAGE_INBOX_APP_IDS.has(appId)) return "page_inbox";
  return "other_app";
}

/* ------------------------ Messenger / Instagram messaging ------------------------ */

interface MessagingCtx {
  provider: WebhookProvider;
  channel: Extract<MessagingChannel, "messenger" | "instagram">;
  accountId: string;
  standby: boolean;
  opts: ParseOptions;
  out: NormalizedEvent[];
  ignored: Record<string, number>;
}

function parseReferral(r: unknown): InboundMessageEvent["referral"] {
  if (!isObj(r)) return null;
  return {
    source: str(r["source"]),
    type: str(r["type"]),
    ref: str(r["ref"]),
    adId: str(r["ad_id"]) ?? (isObj(r["ads_context_data"]) ? str((r["ads_context_data"] as Obj)["ad_id"]) : null),
  };
}

function messengerAttachments(
  list: unknown[],
  text: string | null,
): { content: MessageContent; media: MediaRef[]; story: InboundMessageEvent["story"] } {
  const attachments: Attachment[] = [];
  const media: MediaRef[] = [];
  let story: InboundMessageEvent["story"] = null;
  let location: MessageContent | null = null;
  const unsupported: string[] = [];

  for (const raw of list) {
    if (!isObj(raw)) continue;
    const type = str(raw["type"]) ?? "unknown";
    const payload = isObj(raw["payload"]) ? (raw["payload"] as Obj) : {};
    const url = str(payload["url"]);
    switch (type) {
      case "image":
      case "audio":
      case "video":
      case "file": {
        const isSticker = payload["sticker_id"] !== undefined;
        const kind: Attachment["kind"] = isSticker ? "sticker" : type;
        media.push({ index: attachments.length, kind, url, providerMediaId: null, mimeType: null, voice: type === "audio" });
        attachments.push(attachment(kind, url));
        break;
      }
      case "story_mention": {
        story = { id: str(raw["id"]) ?? str(payload["id"]), url, mention: true };
        media.push({ index: attachments.length, kind: "image", url, providerMediaId: null, mimeType: null, voice: false });
        attachments.push(attachment("image", url));
        break;
      }
      case "location": {
        const coords = isObj(payload["coordinates"]) ? (payload["coordinates"] as Obj) : null;
        const lat = num(coords?.["lat"]);
        const lng = num(coords?.["long"]);
        if (lat !== null && lng !== null) location = { type: "location", latitude: lat, longitude: lng, label: str(raw["title"]) };
        else unsupported.push(type);
        break;
      }
      case "fallback":
      case "share":
      case "ig_reel":
      case "reel":
      case "ig_post":
      case "template":
      case "product":
      default: {
        const link = url ?? str(raw["url"]) ?? str(payload["title"]) ?? str(raw["title"]);
        unsupported.push(link ? `${type}: ${link}` : type);
      }
    }
  }

  if (location) return { content: location, media, story };
  if (attachments.length > 0) return { content: { type: "media", text, attachments }, media, story };
  if (unsupported.length > 0) {
    const providerType = unsupported[0]?.split(":")[0] ?? "unknown";
    const joined = [text, ...unsupported.filter((u) => u.includes(":")).map((u) => u.slice(u.indexOf(":") + 2))].filter(Boolean).join("\n");
    return { content: { type: "unsupported", providerType, text: joined || null }, media, story };
  }
  return { content: { type: "text", text: text ?? "" }, media, story };
}

function parseMessagingItem(item: Obj, ctx: MessagingCtx): void {
  const senderId = isObj(item["sender"]) ? str((item["sender"] as Obj)["id"]) : null;
  const recipientId = isObj(item["recipient"]) ? str((item["recipient"] as Obj)["id"]) : null;
  const occurredAt = toIso(item["timestamp"]);
  const base = { provider: ctx.provider, accountId: ctx.accountId, parentAccountId: null, occurredAt } as const;

  /* message (incl. echoes, quick replies, attachments) */
  if (isObj(item["message"])) {
    const m = item["message"] as Obj;
    const mid = str(m["mid"]);
    if (!mid) return bump(ctx.ignored, "message_without_mid");
    if (m["is_deleted"] === true) return bump(ctx.ignored, "message_deleted");
    const isEcho = m["is_echo"] === true;
    const externalUserId = isEcho ? recipientId : senderId;
    if (!externalUserId) return bump(ctx.ignored, "message_without_user");
    if (m["is_unsupported"] === true) {
      ctx.out.push({
        ...base,
        kind: "message",
        channel: ctx.channel,
        dedupeKey: `${ctx.channel}:msg:${mid}`,
        externalUserId,
        externalMessageId: mid,
        direction: isEcho ? "outbound" : "inbound",
        origin: isEcho ? echoOrigin(str(m["app_id"]), ctx.opts) : null,
        appId: str(m["app_id"]),
        content: { type: "unsupported", providerType: "unsupported", text: null },
        media: [],
        replyToExternalId: null,
        profileName: null,
        username: null,
        referral: null,
        standby: ctx.standby,
        historical: false,
        story: null,
      });
      return;
    }
    const text = str(m["text"]);
    const qr = isObj(m["quick_reply"]) ? str((m["quick_reply"] as Obj)["payload"]) : null;
    let built = messengerAttachments(arr(m["attachments"]), text);
    if (qr !== null && built.content.type === "text") {
      built = { ...built, content: { type: "postback", title: text ?? qr, payload: qr } };
    }
    const replyTo = isObj(m["reply_to"]) ? (m["reply_to"] as Obj) : null;
    let story = built.story;
    if (replyTo && isObj(replyTo["story"])) {
      const s = replyTo["story"] as Obj;
      story = { id: str(s["id"]), url: str(s["url"]), mention: false };
    }
    const appId = str(m["app_id"]);
    const ev: InboundMessageEvent = {
      ...base,
      kind: "message",
      channel: ctx.channel,
      dedupeKey: `${ctx.channel}:msg:${mid}`,
      externalUserId,
      externalMessageId: mid,
      direction: isEcho ? "outbound" : "inbound",
      origin: isEcho ? echoOrigin(appId, ctx.opts) : null,
      appId,
      content: built.content,
      media: built.media,
      replyToExternalId: replyTo ? str(replyTo["mid"]) : null,
      profileName: null,
      username: null,
      referral: parseReferral(m["referral"]) ?? parseReferral(item["referral"]),
      standby: ctx.standby,
      historical: false,
      story,
    };
    ctx.out.push(ev);
    return;
  }

  /* postback (button tap) */
  if (isObj(item["postback"])) {
    const p = item["postback"] as Obj;
    if (!senderId) return bump(ctx.ignored, "postback_without_user");
    const mid = str(p["mid"]) ?? `pb:${senderId}:${str(item["timestamp"]) ?? occurredAt}`;
    const payload = str(p["payload"]) ?? "";
    ctx.out.push({
      ...base,
      kind: "message",
      channel: ctx.channel,
      dedupeKey: `${ctx.channel}:pb:${mid}`,
      externalUserId: senderId,
      externalMessageId: mid,
      direction: "inbound",
      origin: null,
      appId: null,
      content: { type: "postback", title: str(p["title"]) ?? payload, payload },
      media: [],
      replyToExternalId: null,
      profileName: null,
      username: null,
      referral: parseReferral(p["referral"]),
      standby: ctx.standby,
      historical: false,
      story: null,
    });
    return;
  }

  /* read receipts */
  if (isObj(item["read"])) {
    const r = item["read"] as Obj;
    if (!senderId) return bump(ctx.ignored, "read_without_user");
    const mid = str(r["mid"]);
    const watermark = num(r["watermark"]);
    const ev: InboundStatusEvent = {
      ...base,
      kind: "status",
      channel: ctx.channel,
      dedupeKey: `${ctx.channel}:read:${senderId}:${mid ?? watermark ?? occurredAt}`,
      externalUserId: senderId,
      externalMessageIds: mid ? [mid] : [],
      watermark: watermark !== null ? toIso(watermark) : null,
      status: "read",
      error: null,
    };
    ctx.out.push(ev);
    return;
  }

  /* deliveries (Messenger) */
  if (isObj(item["delivery"])) {
    const d = item["delivery"] as Obj;
    if (!senderId) return bump(ctx.ignored, "delivery_without_user");
    const mids = arr(d["mids"]).map(str).filter((x): x is string => Boolean(x));
    const watermark = num(d["watermark"]);
    ctx.out.push({
      ...base,
      kind: "status",
      channel: ctx.channel,
      dedupeKey: `${ctx.channel}:delivery:${senderId}:${mids[0] ?? watermark ?? occurredAt}`,
      externalUserId: senderId,
      externalMessageIds: mids,
      watermark: watermark !== null ? toIso(watermark) : null,
      status: "delivered",
      error: null,
    });
    return;
  }

  /* reactions */
  if (isObj(item["reaction"])) {
    const r = item["reaction"] as Obj;
    const mid = str(r["mid"]);
    if (!senderId || !mid) return bump(ctx.ignored, "reaction_incomplete");
    const action = str(r["action"]) === "unreact" ? "unreact" : "react";
    const ev: InboundReactionEvent = {
      ...base,
      kind: "reaction",
      channel: ctx.channel,
      dedupeKey: `${ctx.channel}:reaction:${mid}:${senderId}:${action}:${str(item["timestamp"]) ?? ""}`,
      externalUserId: senderId,
      externalMessageId: mid,
      action,
      emoji: str(r["emoji"]) ?? str(r["reaction"]),
    };
    ctx.out.push(ev);
    return;
  }

  /* opt-ins (one-time notification / marketing opt-in) */
  if (isObj(item["optin"])) {
    ctx.out.push({
      ...base,
      kind: "account",
      channel: ctx.channel,
      dedupeKey: `${ctx.channel}:optin:${senderId ?? ""}:${str(item["timestamp"]) ?? occurredAt}`,
      event: "optin",
      externalUserId: senderId,
      data: item["optin"] as Obj,
    } satisfies InboundAccountEvent);
    return;
  }

  /* conversation routing / handover */
  for (const key of ["pass_thread_control", "take_thread_control", "request_thread_control", "app_roles"]) {
    if (item[key] !== undefined) {
      ctx.out.push({
        ...base,
        kind: "account",
        channel: ctx.channel,
        dedupeKey: `${ctx.channel}:handover:${key}:${senderId ?? ""}:${str(item["timestamp"]) ?? occurredAt}`,
        event: "messaging_handover",
        externalUserId: senderId,
        data: { type: key, value: item[key] as unknown },
      } satisfies InboundAccountEvent);
      return;
    }
  }

  if (item["referral"] !== undefined) return bump(ctx.ignored, "referral_only");
  if (item["message_edit"] !== undefined) return bump(ctx.ignored, "message_edit");
  if (item["response_feedback"] !== undefined) return bump(ctx.ignored, "response_feedback");
  bump(ctx.ignored, "messaging_unknown");
}

/* ------------------------------- Page feed ---------------------------------- */

const FEED_VERBS: Record<string, InboundCommentEvent["verb"]> = {
  add: "add",
  edit: "edit",
  edited: "edit",
  remove: "remove",
  delete: "remove",
  hide: "hide",
  unhide: "unhide",
};

function parseFeedChange(pageId: string, value: Obj, entryTime: unknown, out: NormalizedEvent[], ignored: Record<string, number>): void {
  if (str(value["item"]) !== "comment") return bump(ignored, `feed_${str(value["item"]) ?? "unknown"}`);
  const verb = FEED_VERBS[str(value["verb"]) ?? ""];
  if (!verb) return bump(ignored, `feed_comment_verb_${str(value["verb"]) ?? "unknown"}`);
  const commentId = str(value["comment_id"]);
  const postId = str(value["post_id"]);
  if (!commentId || !postId) return bump(ignored, "feed_comment_incomplete");
  const from = isObj(value["from"]) ? (value["from"] as Obj) : {};
  const authorId = str(from["id"]) ?? "";
  const parentId = str(value["parent_id"]);
  const post = isObj(value["post"]) ? (value["post"] as Obj) : {};
  out.push({
    kind: "comment",
    provider: "meta_page",
    channel: "fb_comments",
    accountId: pageId,
    parentAccountId: null,
    occurredAt: toIso(value["created_time"] ?? entryTime),
    dedupeKey: `fb_comments:${commentId}:${verb}:${str(value["created_time"]) ?? str(entryTime) ?? ""}`,
    verb,
    commentId,
    parentCommentId: parentId && parentId !== postId ? parentId : null,
    postId,
    authorId,
    authorName: str(from["name"]) ?? "",
    text: str(value["message"]) ?? "",
    isOwn: authorId !== "" && authorId === pageId,
    live: false,
    permalink: str(post["permalink_url"]),
    attachmentUrl: str(value["photo"]) ?? str(value["video"]),
    mediaProductType: str(post["status_type"]),
  });
}

/* ------------------------------ IG comments --------------------------------- */

function parseIgCommentChange(igId: string, field: string, value: Obj, entryTime: unknown, out: NormalizedEvent[], ignored: Record<string, number>): void {
  const commentId = str(value["id"]);
  const media = isObj(value["media"]) ? (value["media"] as Obj) : {};
  const postId = str(media["id"]);
  if (!commentId || !postId) return bump(ignored, "ig_comment_incomplete");
  const from = isObj(value["from"]) ? (value["from"] as Obj) : {};
  const authorId = str(from["id"]) ?? "";
  out.push({
    kind: "comment",
    provider: "meta_instagram",
    channel: "instagram",
    accountId: igId,
    parentAccountId: null,
    occurredAt: toIso(entryTime),
    dedupeKey: `instagram:comment:${commentId}:add`,
    verb: "add",
    commentId,
    parentCommentId: str(value["parent_id"]),
    postId,
    authorId,
    authorName: str(from["username"]) ?? "",
    text: str(value["text"]) ?? "",
    isOwn: authorId !== "" && (authorId === igId || str(from["self_ig_scoped_id"]) === igId),
    live: field === "live_comments",
    permalink: null,
    attachmentUrl: null,
    mediaProductType: str(media["media_product_type"]),
  });
}

/* -------------------------------- WhatsApp ---------------------------------- */

interface WaCtx {
  wabaId: string;
  phoneNumberId: string;
  out: NormalizedEvent[];
  ignored: Record<string, number>;
}

function waMessageContent(m: Obj): { content: MessageContent; media: MediaRef[] } | { reaction: { messageId: string; emoji: string | null } } {
  const type = str(m["type"]) ?? "unknown";
  const body = isObj(m[type]) ? (m[type] as Obj) : {};
  switch (type) {
    case "text":
      return { content: { type: "text", text: str(body["body"]) ?? "" }, media: [] };
    case "image":
    case "video":
    case "audio":
    case "document":
    case "sticker": {
      const kind: Attachment["kind"] = type === "document" ? "file" : type;
      const mimeType = str(body["mime_type"]);
      const fileName = str(body["filename"]);
      const media: MediaRef[] = [
        { index: 0, kind, url: null, providerMediaId: str(body["id"]), mimeType, voice: type === "audio" && body["voice"] === true },
      ];
      return { content: { type: "media", text: str(body["caption"]), attachments: [attachment(kind, null, mimeType, fileName)] }, media };
    }
    case "location": {
      const lat = num(body["latitude"]);
      const lng = num(body["longitude"]);
      if (lat === null || lng === null) return { content: { type: "unsupported", providerType: "location", text: null }, media: [] };
      const label = [str(body["name"]), str(body["address"])].filter(Boolean).join(", ") || null;
      return { content: { type: "location", latitude: lat, longitude: lng, label }, media: [] };
    }
    case "button":
      return { content: { type: "postback", title: str(body["text"]) ?? "", payload: str(body["payload"]) ?? str(body["text"]) ?? "" }, media: [] };
    case "interactive": {
      const it = str(body["type"]);
      const reply = it && isObj(body[it]) ? (body[it] as Obj) : {};
      return { content: { type: "postback", title: str(reply["title"]) ?? "", payload: str(reply["id"]) ?? "" }, media: [] };
    }
    case "reaction": {
      const messageId = str(body["message_id"]) ?? "";
      const emoji = str(body["emoji"]);
      return { reaction: { messageId, emoji: emoji && emoji.length > 0 ? emoji : null } };
    }
    default: {
      const errors = arr(m["errors"]);
      const firstErr = isObj(errors[0]) ? str((errors[0] as Obj)["title"]) : null;
      return { content: { type: "unsupported", providerType: type, text: firstErr }, media: [] };
    }
  }
}

function waReferral(m: Obj): InboundMessageEvent["referral"] {
  const r = isObj(m["referral"]) ? (m["referral"] as Obj) : null;
  if (!r) return null;
  return { source: str(r["source_type"]), type: str(r["media_type"]), ref: str(r["source_url"]) ?? str(r["ctwa_clid"]), adId: str(r["source_id"]) };
}

function pushWaMessage(
  ctx: WaCtx,
  m: Obj,
  opts: { direction: "inbound" | "outbound"; externalUserId: string; profileName: string | null; historical: boolean; origin: MessageOrigin | null },
): void {
  const id = str(m["id"]);
  if (!id) return bump(ctx.ignored, "wa_message_without_id");
  const occurredAt = toIso(m["timestamp"]);
  const built = waMessageContent(m);
  if ("reaction" in built) {
    if (opts.direction === "outbound") return bump(ctx.ignored, "wa_echo_reaction");
    ctx.out.push({
      kind: "reaction",
      provider: "meta_whatsapp",
      channel: "whatsapp",
      accountId: ctx.phoneNumberId,
      parentAccountId: ctx.wabaId,
      occurredAt,
      dedupeKey: `whatsapp:reaction:${id}`,
      externalUserId: opts.externalUserId,
      externalMessageId: built.reaction.messageId,
      action: built.reaction.emoji ? "react" : "unreact",
      emoji: built.reaction.emoji,
    });
    return;
  }
  const context = isObj(m["context"]) ? (m["context"] as Obj) : null;
  ctx.out.push({
    kind: "message",
    provider: "meta_whatsapp",
    channel: "whatsapp",
    accountId: ctx.phoneNumberId,
    parentAccountId: ctx.wabaId,
    occurredAt,
    dedupeKey: `whatsapp:msg:${id}`,
    externalUserId: opts.externalUserId,
    externalMessageId: id,
    direction: opts.direction,
    origin: opts.origin,
    appId: null,
    content: built.content,
    media: built.media,
    replyToExternalId: context ? str(context["id"]) : null,
    profileName: opts.profileName,
    username: null,
    referral: waReferral(m),
    standby: false,
    historical: opts.historical,
    story: null,
  });
}

function parseWaChange(wabaId: string, field: string, value: Obj, out: NormalizedEvent[], ignored: Record<string, number>, entryTime?: unknown): void {
  const metadata = isObj(value["metadata"]) ? (value["metadata"] as Obj) : {};
  const phoneNumberId = str(metadata["phone_number_id"]);

  const accountEvent = (event: InboundAccountEvent["event"], accountId: string) =>
    out.push({
      kind: "account",
      provider: "meta_whatsapp",
      channel: "whatsapp",
      accountId,
      parentAccountId: wabaId,
      occurredAt: new Date().toISOString(),
      dedupeKey: `whatsapp:${event}:${accountId}:${sha256Hex(JSON.stringify(value)).slice(0, 32)}`,
      event,
      externalUserId: null,
      data: value,
    });

  switch (field) {
    case "messages": {
      if (!phoneNumberId) return bump(ignored, "wa_messages_without_phone");
      const ctx: WaCtx = { wabaId, phoneNumberId, out, ignored };
      const names = new Map<string, string>();
      for (const c of arr(value["contacts"])) {
        if (!isObj(c)) continue;
        const waId = str(c["wa_id"]);
        const name = isObj(c["profile"]) ? str((c["profile"] as Obj)["name"]) : null;
        if (waId && name) names.set(waId, name);
      }
      for (const m of arr(value["messages"])) {
        if (!isObj(m)) continue;
        const from = str(m["from"]);
        if (!from) {
          bump(ignored, "wa_message_without_from");
          continue;
        }
        if (str(m["type"]) === "system") {
          bump(ignored, "wa_system_message");
          continue;
        }
        pushWaMessage(ctx, m, { direction: "inbound", externalUserId: from, profileName: names.get(from) ?? null, historical: false, origin: null });
      }
      for (const s of arr(value["statuses"])) {
        if (!isObj(s)) continue;
        const id = str(s["id"]);
        const status = str(s["status"]);
        const recipient = str(s["recipient_id"]);
        if (!id || !recipient || !status || !["sent", "delivered", "read", "failed"].includes(status)) {
          bump(ignored, `wa_status_${status ?? "unknown"}`);
          continue;
        }
        const err = isObj(arr(s["errors"])[0]) ? (arr(s["errors"])[0] as Obj) : null;
        out.push({
          kind: "status",
          provider: "meta_whatsapp",
          channel: "whatsapp",
          accountId: phoneNumberId,
          parentAccountId: wabaId,
          occurredAt: toIso(s["timestamp"]),
          dedupeKey: `whatsapp:status:${id}:${status}`,
          externalUserId: recipient,
          externalMessageIds: [id],
          watermark: null,
          status: status as InboundStatusEvent["status"],
          error: err ? { code: str(err["code"]) ?? "unknown", title: str(err["title"]) ?? str(err["message"]) } : null,
        });
      }
      return;
    }
    case "smb_message_echoes": {
      if (!phoneNumberId) return bump(ignored, "wa_echo_without_phone");
      const ctx: WaCtx = { wabaId, phoneNumberId, out, ignored };
      for (const m of arr(value["message_echoes"])) {
        if (!isObj(m)) continue;
        const to = str(m["to"]);
        if (!to) continue;
        pushWaMessage(ctx, m, { direction: "outbound", externalUserId: to, profileName: null, historical: false, origin: "wa_business_app" });
      }
      return;
    }
    case "history": {
      if (!phoneNumberId) return bump(ignored, "wa_history_without_phone");
      const ctx: WaCtx = { wabaId, phoneNumberId, out, ignored };
      for (const h of arr(value["history"])) {
        if (!isObj(h)) continue;
        if (arr(h["errors"]).length > 0) {
          bump(ignored, "wa_history_error");
          continue;
        }
        for (const thread of arr(h["threads"])) {
          if (!isObj(thread)) continue;
          const waId = str(thread["id"]);
          if (!waId) continue;
          for (const m of arr(thread["messages"])) {
            if (!isObj(m)) continue;
            const inbound = str(m["from"]) === waId;
            pushWaMessage(ctx, m, {
              direction: inbound ? "inbound" : "outbound",
              externalUserId: waId,
              profileName: null,
              historical: true,
              origin: inbound ? null : "wa_business_app",
            });
          }
        }
      }
      return;
    }
    case "phone_number_quality_update":
      accountEvent("wa_quality_update", phoneNumberId ?? wabaId);
      return;
    case "phone_number_name_update":
      accountEvent("wa_name_update", phoneNumberId ?? wabaId);
      return;
    case "account_update": {
      const event = str(value["event"]) ?? "";
      accountEvent(event === "PARTNER_REMOVED" ? "wa_partner_removed" : "wa_account_update", phoneNumberId ?? wabaId);
      return;
    }
    case "smb_app_state_sync":
      accountEvent("wa_coexistence_state_sync", phoneNumberId ?? wabaId);
      return;
    case "message_template_status_update":
    case "message_template_quality_update":
    case "template_category_update": {
      const metaTemplateId = str(value["message_template_id"]);
      if (!metaTemplateId) return bump(ignored, `wa_${field}_without_id`);
      const update = field === "message_template_status_update" ? "status" : field === "message_template_quality_update" ? "quality" : "category";
      const rawStatus = update === "status" ? str(value["event"]) : null;
      const otherInfo = isObj(value["other_info"]) ? (value["other_info"] as Obj) : null;
      const reason =
        normalizeRejectedReason(value["reason"]) ??
        (otherInfo ? [str(otherInfo["title"]), str(otherInfo["description"])].filter(Boolean).join(": ") || null : null) ??
        normalizeRejectedReason(value["disable_info"]);
      const newCategory = str(value["new_category"]);
      const ev: InboundTemplateEvent = {
        kind: "template",
        provider: "meta_whatsapp",
        channel: "whatsapp",
        accountId: wabaId,
        parentAccountId: wabaId,
        occurredAt: toIso(value["timestamp"] ?? entryTime),
        dedupeKey: `whatsapp:template:${update}:${metaTemplateId}:${sha256Hex(JSON.stringify(value)).slice(0, 24)}`,
        update,
        metaTemplateId,
        name: str(value["message_template_name"]),
        language: str(value["message_template_language"]),
        status: rawStatus ? normalizeTemplateStatus(rawStatus) : null,
        rawStatus,
        reason: update === "status" ? reason : null,
        qualityRating: update === "quality" ? (str(value["new_quality_score"])?.toUpperCase() ?? null) : null,
        previousQualityRating: update === "quality" ? (str(value["previous_quality_score"])?.toUpperCase() ?? null) : null,
        category: update === "category" && newCategory ? normalizeTemplateCategory(newCategory) : null,
        previousCategory: update === "category" ? str(value["previous_category"]) : null,
      };
      out.push(ev);
      return;
    }
    default:
      bump(ignored, `wa_field_${field}`);
  }
}

/* ---------------------------------- entry ----------------------------------- */

/**
 * Parses one raw Meta webhook body into normalized events. Never throws on unknown content.
 * Returns null when the body isn't a Meta webhook object we handle.
 */
export function parseMetaWebhook(body: unknown, opts: ParseOptions = {}): ParsedWebhook | null {
  if (!isObj(body)) return null;
  const object = str(body["object"]);
  const provider = providerForObject(object);
  if (!provider || !object) return null;
  const out: NormalizedEvent[] = [];
  const ignored: Record<string, number> = {};

  for (const rawEntry of arr(body["entry"])) {
    if (!isObj(rawEntry)) continue;
    const entryId = str(rawEntry["id"]);
    if (!entryId) {
      bump(ignored, "entry_without_id");
      continue;
    }
    const entryTime = rawEntry["time"];

    if (provider === "meta_whatsapp") {
      for (const ch of arr(rawEntry["changes"])) {
        if (!isObj(ch) || !isObj(ch["value"])) continue;
        parseWaChange(entryId, str(ch["field"]) ?? "", ch["value"] as Obj, out, ignored, entryTime);
      }
      continue;
    }

    const channel = provider === "meta_page" ? "messenger" : "instagram";
    for (const [key, standby] of [
      ["messaging", false],
      ["standby", true],
    ] as const) {
      for (const item of arr(rawEntry[key])) {
        if (!isObj(item)) continue;
        parseMessagingItem(item, { provider, channel, accountId: entryId, standby, opts, out, ignored });
      }
    }

    for (const ch of arr(rawEntry["changes"])) {
      if (!isObj(ch)) continue;
      const field = str(ch["field"]) ?? "";
      const value = isObj(ch["value"]) ? (ch["value"] as Obj) : null;
      if (!value) continue;
      if (provider === "meta_page" && field === "feed") parseFeedChange(entryId, value, entryTime, out, ignored);
      else if (provider === "meta_instagram" && (field === "comments" || field === "live_comments")) parseIgCommentChange(entryId, field, value, entryTime, out, ignored);
      else if (provider === "meta_instagram" && field === "messages" && isObj(value["sender"])) {
        // Some IG Login deliveries use the `changes` shape for messaging (e.g. dashboard tests).
        parseMessagingItem(value, { provider, channel, accountId: entryId, standby: false, opts, out, ignored });
      } else bump(ignored, `${provider}_field_${field || "unknown"}`);
    }
  }

  return { provider, object, events: out, ignored };
}
