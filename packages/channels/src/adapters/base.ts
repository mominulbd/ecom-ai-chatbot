import type { ChannelType, MessageContent, ProductCard, QuickReply } from "@ecom/contracts";
import { formatBDT } from "@ecom/shared/format";
import { MetaApiError } from "../errors.js";
import type { NormalizedEvent } from "../events.js";
import { clampTitle, splitText, type TextLimit } from "../format.js";
import type { GraphClient } from "../graph.js";
import { parseMetaWebhook, type ParseOptions } from "../webhook.js";
import type {
  AdapterCapabilities,
  ChannelAdapter,
  ChannelCredentials,
  CommentReplyResult,
  ProfileResult,
  Recipient,
  SendOptions,
  SendResult,
} from "./types.js";
import { productPayload } from "./types.js";

export function unsupported(type: ChannelType, op: string): never {
  throw new MetaApiError({ kind: "unsupported", message: `${op} is not supported on ${type}` });
}

export function invalid(message: string): never {
  throw new MetaApiError({ kind: "invalid_request", message });
}

export function mapsLink(lat: number, lng: number): string {
  return `https://maps.google.com/?q=${lat},${lng}`;
}

export function productCaption(p: ProductCard, locale: "bn" | "en"): string {
  const price = formatBDT(p.priceMinor, locale);
  return [p.title, p.subtitle, price].filter((x): x is string => Boolean(x && x.trim())).join("\n");
}

/** Base with defaults that throw "unsupported" and a filtered parseWebhook. */
export abstract class BaseAdapter implements ChannelAdapter {
  abstract readonly type: ChannelType;
  abstract readonly capabilities: AdapterCapabilities;
  abstract readonly textLimit: TextLimit;

  constructor(protected readonly graph: GraphClient) {}

  parseWebhook(body: unknown, opts?: ParseOptions): NormalizedEvent[] {
    const parsed = parseMetaWebhook(body, {
      appId: opts?.appId ?? this.graph.config.appId,
      instagramAppId: opts?.instagramAppId ?? this.graph.config.instagramAppId,
    });
    if (!parsed) return [];
    return parsed.events.filter((e) => e.channel === this.type);
  }

  sendText(_c: ChannelCredentials, _to: Recipient, _text: string, _o?: SendOptions): Promise<SendResult> {
    return unsupported(this.type, "sendText");
  }
  sendImage(_c: ChannelCredentials, _to: Recipient, _url: string, _o?: SendOptions & { caption?: string | null }): Promise<SendResult> {
    return unsupported(this.type, "sendImage");
  }
  sendQuickReplies(_c: ChannelCredentials, _to: Recipient, _text: string, _r: QuickReply[], _o?: SendOptions): Promise<SendResult> {
    return unsupported(this.type, "sendQuickReplies");
  }
  sendContent(_c: ChannelCredentials, _to: Recipient, _content: MessageContent, _o?: SendOptions): Promise<SendResult> {
    return unsupported(this.type, "sendContent");
  }
  markSeen(_c: ChannelCredentials, _to: Recipient, _o?: { messageId?: string | null }): Promise<void> {
    return unsupported(this.type, "markSeen");
  }
  typing(_c: ChannelCredentials, _to: Recipient, _on: boolean, _o?: { messageId?: string | null }): Promise<void> {
    return unsupported(this.type, "typing");
  }
  replyToComment(_c: ChannelCredentials, _commentId: string, _text: string): Promise<CommentReplyResult> {
    return unsupported(this.type, "replyToComment");
  }
  privateReply(_c: ChannelCredentials, _commentId: string, _text: string): Promise<SendResult> {
    return unsupported(this.type, "privateReply");
  }
  hideComment(_c: ChannelCredentials, _commentId: string, _hidden: boolean): Promise<void> {
    return unsupported(this.type, "hideComment");
  }
  fetchProfile(_c: ChannelCredentials, _userId: string): Promise<ProfileResult | null> {
    return Promise.resolve(null);
  }
}

/* ------------------- Messenger Platform Send API (Messenger + IG) ------------------- */

type SendApiMessage = Record<string, unknown>;

interface SendApiResponse {
  recipient_id?: string;
  message_id?: string;
}

/**
 * Shared Send API rendering for Messenger (graph.facebook.com/{page-id}/messages, page token) and
 * Instagram API with Instagram Login (graph.instagram.com/{ig-id}/messages, Bearer IG user token).
 */
export abstract class SendApiAdapter extends BaseAdapter {
  protected abstract post(cred: ChannelCredentials, body: Record<string, unknown>): Promise<SendApiResponse>;
  protected abstract readonly quickReplyMax: number;

  protected envelope(to: Recipient | { comment_id: string }, opts?: SendOptions): Record<string, unknown> {
    const recipient = "id" in to ? { id: to.id } : to;
    if (opts?.humanAgentTag) return { recipient, messaging_type: "MESSAGE_TAG", tag: "HUMAN_AGENT" };
    return { recipient, messaging_type: "RESPONSE" };
  }

  protected withReply(message: SendApiMessage, opts?: SendOptions): SendApiMessage {
    return opts?.replyToExternalId ? { ...message, reply_to: { mid: opts.replyToExternalId } } : message;
  }

  protected async sendMessage(cred: ChannelCredentials, to: Recipient, message: SendApiMessage, opts?: SendOptions): Promise<SendApiResponse> {
    return this.post(cred, { ...this.envelope(to, opts), message: this.withReply(message, opts) });
  }

  private collect(results: SendApiResponse[]): SendResult {
    return {
      externalMessageIds: results.map((r) => r.message_id).filter((x): x is string => Boolean(x)),
      recipientId: results.find((r) => r.recipient_id)?.recipient_id ?? null,
    };
  }

  override async sendText(cred: ChannelCredentials, to: Recipient, text: string, opts?: SendOptions): Promise<SendResult> {
    const chunks = splitText(text, this.textLimit);
    if (chunks.length === 0) invalid("Message text is empty");
    const results: SendApiResponse[] = [];
    for (const [i, chunk] of chunks.entries()) {
      // Only the first chunk quotes the replied-to message.
      results.push(await this.sendMessage(cred, to, { text: chunk }, i === 0 ? opts : { ...opts, replyToExternalId: null }));
    }
    return this.collect(results);
  }

  override async sendImage(cred: ChannelCredentials, to: Recipient, imageUrl: string, opts?: SendOptions & { caption?: string | null }): Promise<SendResult> {
    const results: SendApiResponse[] = [];
    results.push(await this.sendMessage(cred, to, { attachment: { type: "image", payload: { url: imageUrl, is_reusable: true } } }, opts));
    if (opts?.caption?.trim()) {
      const r = await this.sendText(cred, to, opts.caption, { ...opts, replyToExternalId: null });
      return { externalMessageIds: [...this.collect(results).externalMessageIds, ...r.externalMessageIds], recipientId: r.recipientId };
    }
    return this.collect(results);
  }

  protected quickRepliesPayload(replies: QuickReply[]): Array<Record<string, unknown>> {
    return replies.slice(0, this.quickReplyMax).map((r) => ({ content_type: "text", title: clampTitle(r.title, 20), payload: r.payload.slice(0, 1000) }));
  }

  override async sendQuickReplies(cred: ChannelCredentials, to: Recipient, text: string, replies: QuickReply[], opts?: SendOptions): Promise<SendResult> {
    if (replies.length === 0) return this.sendText(cred, to, text, opts);
    const chunks = splitText(text, this.textLimit);
    if (chunks.length === 0) invalid("Quick replies need a message text");
    const results: SendApiResponse[] = [];
    for (const [i, chunk] of chunks.entries()) {
      const last = i === chunks.length - 1;
      const message: SendApiMessage = last ? { text: chunk, quick_replies: this.quickRepliesPayload(replies) } : { text: chunk };
      results.push(await this.sendMessage(cred, to, message, i === 0 ? opts : { ...opts, replyToExternalId: null }));
    }
    return this.collect(results);
  }

  protected async sendProducts(cred: ChannelCredentials, to: Recipient, products: ProductCard[], opts?: SendOptions): Promise<SendApiResponse> {
    const locale = opts?.locale ?? "bn";
    const elements = products.slice(0, 10).map((p) => {
      const subtitle = [p.subtitle, formatBDT(p.priceMinor, locale)].filter(Boolean).join(" · ");
      return {
        title: clampTitle(p.title, 80),
        subtitle: clampTitle(subtitle, 80),
        ...(p.imageUrl ? { image_url: p.imageUrl } : {}),
        buttons: p.inStock
          ? [{ type: "postback", title: clampTitle(opts?.labels?.order ?? "Order", 20), payload: productPayload(p.productId, p.variantId) }]
          : undefined,
      };
    });
    return this.sendMessage(cred, to, { attachment: { type: "template", payload: { template_type: "generic", elements } } }, opts);
  }

  override async sendContent(cred: ChannelCredentials, to: Recipient, content: MessageContent, opts?: SendOptions): Promise<SendResult> {
    switch (content.type) {
      case "text":
        return content.quickReplies?.length
          ? this.sendQuickReplies(cred, to, content.text, content.quickReplies, opts)
          : this.sendText(cred, to, content.text, opts);
      case "order_confirmation":
        return this.sendText(cred, to, content.text, opts);
      case "postback":
        return this.sendText(cred, to, content.title, opts);
      case "location":
        return this.sendText(cred, to, [content.label, mapsLink(content.latitude, content.longitude)].filter(Boolean).join("\n"), opts);
      case "media": {
        const ids: string[] = [];
        let recipientId: string | null = null;
        if (content.text?.trim()) {
          const r = await this.sendText(cred, to, content.text, opts);
          ids.push(...r.externalMessageIds);
          recipientId = r.recipientId;
        }
        for (const a of content.attachments) {
          if (!a.url) invalid("Attachment has no public URL (rehost first)");
          const type = a.kind === "sticker" ? "image" : a.kind;
          const r = await this.sendMessage(cred, to, { attachment: { type, payload: { url: a.url, is_reusable: true } } }, { ...opts, replyToExternalId: null });
          if (r.message_id) ids.push(r.message_id);
          recipientId ??= r.recipient_id ?? null;
        }
        return { externalMessageIds: ids, recipientId };
      }
      case "products": {
        const ids: string[] = [];
        if (content.text?.trim()) ids.push(...(await this.sendText(cred, to, content.text, opts)).externalMessageIds);
        const r = await this.sendProducts(cred, to, content.products, { ...opts, replyToExternalId: null });
        if (r.message_id) ids.push(r.message_id);
        return { externalMessageIds: ids, recipientId: r.recipient_id ?? null };
      }
      case "template":
        return invalid(`${this.type} does not support WhatsApp templates`);
      case "event":
        return invalid("Internal event lines are never sent to customers");
      case "unsupported":
        return invalid("Unsupported content cannot be sent");
    }
  }

  protected async senderAction(cred: ChannelCredentials, to: Recipient, action: "mark_seen" | "typing_on" | "typing_off"): Promise<void> {
    await this.post(cred, { recipient: { id: to.id }, sender_action: action });
  }

  override markSeen(cred: ChannelCredentials, to: Recipient): Promise<void> {
    return this.senderAction(cred, to, "mark_seen");
  }

  override typing(cred: ChannelCredentials, to: Recipient, on: boolean): Promise<void> {
    return this.senderAction(cred, to, on ? "typing_on" : "typing_off");
  }

  override async privateReply(cred: ChannelCredentials, commentId: string, text: string): Promise<SendResult> {
    const chunks = splitText(text, this.textLimit);
    const first = chunks[0];
    if (!first) invalid("Private reply text is empty");
    // Only ONE private reply is allowed per comment: never split it into several sends.
    const r = await this.post(cred, { recipient: { comment_id: commentId }, message: { text: first } });
    return { externalMessageIds: r.message_id ? [r.message_id] : [], recipientId: r.recipient_id ?? null };
  }
}
