import type { MessageContent, QuickReply, TemplateSendParameters, WaTemplateCategory, WaTemplateComponents } from "@ecom/contracts";
import type { ChannelCredentials, Recipient, ResolvedMedia, SendOptions, SendResult } from "./types.js";
import { BaseAdapter, invalid, mapsLink, productCaption } from "./base.js";
import { CHANNEL_TEXT_LIMITS, QUICK_REPLY_LIMITS, clampTitle, splitText, truncateText } from "../format.js";
import { MetaApiError, metaErrorFromResponse } from "../errors.js";
import { productPayload } from "./types.js";
import { fromMetaTemplate, toMetaCreateComponents, toMetaSendComponents, type ParsedMetaTemplate } from "../templates.js";

export interface CreateTemplateInput {
  name: string;
  language: string;
  category: WaTemplateCategory;
  allowCategoryChange: boolean;
  components: WaTemplateComponents;
  /** Resumable Upload handle of the header sample (media headers). */
  headerHandle?: string | null;
}

export interface CreateTemplateResult {
  id: string;
  status: string | null;
  category: string | null;
}

export interface SendTemplateInput {
  name: string;
  language: string;
  components: WaTemplateComponents;
  parameters: TemplateSendParameters;
  headerMediaUrl?: string | null;
  headerFileName?: string | null;
}

export interface TemplatePage {
  items: ParsedMetaTemplate[];
  /** Raw items that could not be parsed (missing id/name/language). */
  skipped: number;
  nextCursor: string | null;
}

/** Graph fields requested when listing templates. */
export const TEMPLATE_FIELDS = "id,name,language,status,category,components,rejected_reason,quality_score,parameter_format";

function wabaOf(cred: ChannelCredentials): string {
  if (!cred.externalParentId) invalid("WhatsApp connection has no WABA id");
  return cred.externalParentId;
}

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
        if (content.components && content.parameters) {
          return this.sendTemplate(cred, to, {
            name: content.name,
            language: content.language,
            components: content.components,
            parameters: content.parameters,
            headerMediaUrl: content.headerMediaUrl ?? null,
          });
        }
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

  /* ------------------------------ message templates ------------------------------ */

  /** Sends an approved template (allowed outside the 24 h customer service window). Never quotes a message. */
  async sendTemplate(cred: ChannelCredentials, to: Recipient, input: SendTemplateInput): Promise<SendResult> {
    let components: Record<string, unknown>[];
    try {
      components = toMetaSendComponents(input);
    } catch (err) {
      invalid((err as Error).message);
    }
    const template: Record<string, unknown> = { name: input.name, language: { code: input.language } };
    if (components.length > 0) template["components"] = components;
    return this.collect([await this.send(cred, to, { type: "template", template })]);
  }

  /** POST /{waba-id}/message_templates. Meta answers with the new id and the (possibly re-categorized) category. */
  async createTemplate(cred: ChannelCredentials, input: CreateTemplateInput): Promise<CreateTemplateResult> {
    const res = await this.graph.post<{ id?: string; status?: string; category?: string }>(`/${wabaOf(cred)}/message_templates`, {
      token: cred.accessToken,
      json: {
        name: input.name,
        language: input.language,
        category: input.category,
        allow_category_change: input.allowCategoryChange,
        parameter_format: "positional",
        components: toMetaCreateComponents(input.components, input.headerHandle ?? null),
      },
    });
    if (!res.id) throw new MetaApiError({ kind: "unknown", message: "Meta did not return a template id" });
    return { id: res.id, status: res.status ?? null, category: res.category ?? null };
  }

  /** One page of GET /{waba-id}/message_templates (cursor = Graph `after` cursor). */
  async listTemplates(cred: ChannelCredentials, opts: { limit?: number; after?: string | null; name?: string } = {}): Promise<TemplatePage> {
    const res = await this.graph.get<{ data?: unknown[]; paging?: { cursors?: { after?: string }; next?: string } }>(
      `/${wabaOf(cred)}/message_templates`,
      { token: cred.accessToken, query: { fields: TEMPLATE_FIELDS, limit: opts.limit ?? 100, after: opts.after ?? undefined, name: opts.name } },
    );
    const items: ParsedMetaTemplate[] = [];
    let skipped = 0;
    for (const raw of res.data ?? []) {
      const t = fromMetaTemplate(raw);
      if (t) items.push(t);
      else skipped++;
    }
    return { items, skipped, nextCursor: res.paging?.next ? (res.paging.cursors?.after ?? null) : null };
  }

  /** Every template of the WABA (follows cursors; `max` guards against runaway paging). */
  async listAllTemplates(cred: ChannelCredentials, max = 2_000): Promise<ParsedMetaTemplate[]> {
    const all: ParsedMetaTemplate[] = [];
    let after: string | null = null;
    for (let i = 0; i < 50; i++) {
      const page = await this.listTemplates(cred, { limit: 100, after });
      all.push(...page.items);
      if (!page.nextCursor || all.length >= max) break;
      after = page.nextCursor;
    }
    return all.slice(0, max);
  }

  /**
   * DELETE /{waba-id}/message_templates. With `metaTemplateId` only that language version is deleted; with only the
   * name, every language of the template is deleted.
   */
  async deleteTemplate(cred: ChannelCredentials, input: { name: string; metaTemplateId?: string | null }): Promise<void> {
    await this.graph.delete(`/${wabaOf(cred)}/message_templates`, {
      token: cred.accessToken,
      query: { name: input.name, hsm_id: input.metaTemplateId ?? undefined },
    });
  }

  /**
   * Uploads a header sample with the Resumable Upload API and returns its handle (`example.header_handle`).
   *   POST /{app-id}/uploads?file_name&file_length&file_type  -> { id: "upload:..." }
   *   POST /{upload-id}  (Authorization: OAuth <token>, file_offset: 0, raw bytes) -> { h }
   */
  async uploadTemplateSample(cred: ChannelCredentials, file: { body: Uint8Array; mimeType: string; fileName: string }): Promise<string> {
    const appId = this.graph.config.appId;
    if (!appId) invalid("META_APP_ID is not configured");
    const session = await this.graph.post<{ id?: string }>(`/${appId}/uploads`, {
      token: cred.accessToken,
      query: { file_name: file.fileName, file_length: file.body.byteLength, file_type: file.mimeType },
    });
    if (!session.id) throw new MetaApiError({ kind: "unknown", message: "Meta did not return an upload session" });
    const fetchImpl = this.graph.config.fetch ?? fetch;
    const url = `https://graph.facebook.com/${this.graph.version}/${session.id}`;
    let res: Response;
    try {
      res = await fetchImpl(url, {
        method: "POST",
        headers: { authorization: `OAuth ${cred.accessToken}`, file_offset: "0", "content-type": "application/octet-stream" },
        body: file.body,
        signal: AbortSignal.timeout(120_000),
      });
    } catch (err) {
      throw new MetaApiError({ kind: "timeout", message: "Template sample upload failed", cause: err });
    }
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text.slice(0, 300) };
    }
    if (!res.ok) throw metaErrorFromResponse(res.status, json);
    const h = (json as { h?: string } | null)?.h;
    if (!h) throw new MetaApiError({ kind: "unknown", message: "Meta did not return an upload handle" });
    return h;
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
