import type { MessageContent, QuickReply } from "@ecom/contracts";
import type { ChannelCredentials, Recipient, ResolvedMedia, SendOptions, SendResult } from "./types.js";
import { BaseAdapter, invalid, mapsLink, productCaption } from "./base.js";
import { CHANNEL_TEXT_LIMITS, QUICK_REPLY_LIMITS, clampTitle, splitText, truncateText } from "../format.js";
import { MetaApiError } from "../errors.js";
import { productPayload } from "./types.js";

interface WaSendResponse {
  messages?: Array<{ id?: string; message_status?: string }>;
  contacts?: Array<{ input?: string; wa_id?: string }>;
}

/** WhatsApp interactive body text limit. */
const INTERACTIVE_BODY_MAX = 1024;

/**
 * WhatsApp Cloud API with the business (system-user) token from Embedded Signup.
 *   POST graph.facebook.com/{version}/{phone-number-id}/messages
 */
export class WhatsAppAdapter extends BaseAdapter {
  readonly type = "whatsapp" as const;
  readonly capabilities = { messaging: true, comments: false, typing: true, markSeen: true, quickReplies: true, profile: false };
  readonly textLimit = CHANNEL_TEXT_LIMITS.whatsapp;

  private async send(cred: ChannelCredentials, to: Recipient, payload: Record<string, unknown>, opts?: SendOptions): Promise<WaSendResponse> {
    const body: Record<string, unknown> = { messaging_product: "whatsapp", recipient_type: "individual", to: to.id, ...payload };
    if (opts?.replyToExternalId) body["context"] = { message_id: opts.replyToExternalId };
    return this.graph.post<WaSendResponse>(`/${cred.externalId}/messages`, { token: cred.accessToken, json: body });
  }

  private collect(results: WaSendResponse[]): SendResult {
    return {
      externalMessageIds: results.flatMap((r) => (r.messages ?? []).map((m) => m.id).filter((x): x is string => Boolean(x))),
      recipientId: results.find((r) => r.contacts?.[0]?.wa_id)?.contacts?.[0]?.wa_id ?? null,
    };
  }

  override async sendText(cred: ChannelCredentials, to: Recipient, text: string, opts?: SendOptions): Promise<SendResult> {
    const chunks = splitText(text, this.textLimit);
    if (chunks.length === 0) invalid("Message text is empty");
    const results: WaSendResponse[] = [];
    for (const [i, chunk] of chunks.entries()) {
      results.push(
        await this.send(cred, to, { type: "text", text: { body: chunk, preview_url: /https?:\/\//.test(chunk) } }, i === 0 ? opts : { ...opts, replyToExternalId: null }),
      );
    }
    return this.collect(results);
  }

  override async sendImage(cred: ChannelCredentials, to: Recipient, imageUrl: string, opts?: SendOptions & { caption?: string | null }): Promise<SendResult> {
    const caption = opts?.caption?.trim() ? truncateText(opts.caption.trim(), { maxChars: 1024 }) : undefined;
    const r = await this.send(cred, to, { type: "image", image: { link: imageUrl, ...(caption ? { caption } : {}) } }, opts);
    return this.collect([r]);
  }

  /**
   * <= 3 options -> reply buttons; <= 10 -> list message; more are cut to 10.
   * Text longer than the interactive body limit is sent first as plain text.
   */
  override async sendQuickReplies(cred: ChannelCredentials, to: Recipient, text: string, replies: QuickReply[], opts?: SendOptions): Promise<SendResult> {
    if (replies.length === 0) return this.sendText(cred, to, text, opts);
    const chunks = splitText(text, { maxChars: INTERACTIVE_BODY_MAX });
    if (chunks.length === 0) invalid("Quick replies need a message text");
    const results: WaSendResponse[] = [];
    for (const chunk of chunks.slice(0, -1)) {
      results.push(await this.send(cred, to, { type: "text", text: { body: chunk } }, results.length === 0 ? opts : undefined));
    }
    const body = { text: chunks[chunks.length - 1] ?? "" };
    const replyOpts = results.length === 0 ? opts : undefined;
    if (replies.length <= QUICK_REPLY_LIMITS.whatsappButtons.max) {
      results.push(
        await this.send(
          cred,
          to,
          {
            type: "interactive",
            interactive: {
              type: "button",
              body,
              action: {
                buttons: replies.map((r) => ({ type: "reply", reply: { id: r.payload.slice(0, 256), title: clampTitle(r.title, QUICK_REPLY_LIMITS.whatsappButtons.titleChars) } })),
              },
            },
          },
          replyOpts,
        ),
      );
    } else {
      const rows = replies
        .slice(0, QUICK_REPLY_LIMITS.whatsappList.max)
        .map((r) => ({ id: r.payload.slice(0, 200), title: clampTitle(r.title, QUICK_REPLY_LIMITS.whatsappList.titleChars) }));
      results.push(
        await this.send(
          cred,
          to,
          {
            type: "interactive",
            interactive: {
              type: "list",
              body,
              action: { button: clampTitle(opts?.labels?.choose ?? "Options", 20), sections: [{ title: clampTitle(opts?.labels?.choose ?? "Options", 24), rows }] },
            },
          },
          replyOpts,
        ),
      );
    }
    return this.collect(results);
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
        return this.collect([
          await this.send(
            cred,
            to,
            { type: "location", location: { latitude: content.latitude, longitude: content.longitude, ...(content.label ? { name: content.label } : {}) } },
            opts,
          ),
        ]);
      case "template":
        return this.collect([await this.send(cred, to, { type: "template", template: { name: content.name, language: { code: content.language } } }, opts)]);
      case "media": {
        const results: WaSendResponse[] = [];
        const caption = content.text?.trim() ? truncateText(content.text.trim(), { maxChars: 1024 }) : null;
        for (const [i, a] of content.attachments.entries()) {
          if (!a.url) invalid("Attachment has no public URL (rehost first)");
          const type = a.kind === "file" ? "document" : a.kind;
          const media: Record<string, unknown> = { link: a.url };
          // Captions are allowed on image/video/document, only on the first attachment.
          if (i === 0 && caption && (type === "image" || type === "video" || type === "document")) media["caption"] = caption;
          if (type === "document" && a.fileName) media["filename"] = a.fileName;
          results.push(await this.send(cred, to, { type, [type]: media }, i === 0 ? opts : undefined));
        }
        if (caption && !content.attachments.some((a) => ["image", "video", "file"].includes(a.kind))) {
          results.push(await this.send(cred, to, { type: "text", text: { body: caption } }));
        }
        return this.collect(results);
      }
      case "products": {
        const locale = opts?.locale ?? "bn";
        const ids: string[] = [];
        let recipientId: string | null = null;
        if (content.text?.trim()) {
          const r = await this.sendText(cred, to, content.text, opts);
          ids.push(...r.externalMessageIds);
          recipientId = r.recipientId;
        }
        for (const p of content.products) {
          const caption = productCaption(p, locale);
          const r = p.imageUrl
            ? await this.send(cred, to, { type: "image", image: { link: p.imageUrl, caption: truncateText(caption, { maxChars: 1024 }) } })
            : await this.send(cred, to, { type: "text", text: { body: caption } });
          const c = this.collect([r]);
          ids.push(...c.externalMessageIds);
          recipientId ??= c.recipientId;
        }
        const orderable = content.products.filter((p) => p.inStock);
        if (orderable.length > 0) {
          const label = opts?.labels?.order ?? "Order";
          const replies = orderable.map((p) => ({
            title: orderable.length === 1 ? label : `${label}: ${p.title}`,
            payload: productPayload(p.productId, p.variantId),
          }));
          const r = await this.sendQuickReplies(cred, to, opts?.labels?.choose ?? label, replies, opts?.labels ? { labels: opts.labels } : undefined);
          ids.push(...r.externalMessageIds);
        }
        return { externalMessageIds: ids, recipientId };
      }
      case "event":
        return invalid("Internal event lines are never sent to customers");
      case "unsupported":
        return invalid("Unsupported content cannot be sent");
    }
  }

  /** Read receipt for an inbound message (blue ticks). No-op without a message id. */
  override async markSeen(cred: ChannelCredentials, _to: Recipient, opts?: { messageId?: string | null }): Promise<void> {
    if (!opts?.messageId) return;
    await this.graph.post(`/${cred.externalId}/messages`, {
      token: cred.accessToken,
      json: { messaging_product: "whatsapp", status: "read", message_id: opts.messageId },
    });
  }

  /** Typing indicator (shown up to 25 s or until we reply); requires the inbound message id. */
  override async typing(cred: ChannelCredentials, _to: Recipient, on: boolean, opts?: { messageId?: string | null }): Promise<void> {
    if (!on || !opts?.messageId) return;
    await this.graph.post(`/${cred.externalId}/messages`, {
      token: cred.accessToken,
      json: { messaging_product: "whatsapp", status: "read", message_id: opts.messageId, typing_indicator: { type: "text" } },
    });
  }

  /** Resolves a WhatsApp media id to a short-lived download URL (needs the token to download). */
  async resolveMedia(cred: ChannelCredentials, mediaId: string): Promise<ResolvedMedia> {
    const m = await this.graph.get<{ url?: string; mime_type?: string; file_size?: number | string; sha256?: string }>(`/${mediaId}`, {
      token: cred.accessToken,
      query: { phone_number_id: cred.externalId },
    });
    if (!m.url) throw new MetaApiError({ kind: "unknown", message: "WhatsApp media has no URL" });
    return { url: m.url, mimeType: m.mime_type ?? null, sizeBytes: m.file_size !== undefined ? Number(m.file_size) : null, sha256: m.sha256 ?? null };
  }

  /**
   * Downloads a media URL returned by resolveMedia (Authorization: Bearer). Enforces `maxBytes`.
   */
  async downloadMedia(cred: ChannelCredentials, url: string, maxBytes = 25 * 1024 * 1024): Promise<{ body: Uint8Array; mimeType: string | null }> {
    const fetchImpl = this.graph.config.fetch ?? fetch;
    let res: Response;
    try {
      res = await fetchImpl(url, { headers: { authorization: `Bearer ${cred.accessToken}` }, signal: AbortSignal.timeout(60_000) });
    } catch (err) {
      throw new MetaApiError({ kind: "temporary", message: "WhatsApp media download failed", cause: err });
    }
    if (!res.ok) {
      throw new MetaApiError({ kind: res.status === 401 ? "token_invalid" : res.status >= 500 ? "temporary" : "invalid_request", message: `WhatsApp media download HTTP ${res.status}`, httpStatus: res.status });
    }
    const declared = Number(res.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > maxBytes) throw new MetaApiError({ kind: "invalid_request", message: `Media too large (${declared} bytes)` });
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) throw new MetaApiError({ kind: "invalid_request", message: `Media too large (${buf.byteLength} bytes)` });
    return { body: buf, mimeType: res.headers.get("content-type") };
  }
}
