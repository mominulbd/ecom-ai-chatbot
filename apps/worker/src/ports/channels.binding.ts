/**
 * Binds the worker's ChannelsPort to @ecom/channels (Meta adapters, webhook parser, health checks) and maps
 * MetaApiError kinds onto the worker's retry semantics (ChannelSendError).
 */
import type { MessageContent, WebhookProvider } from "@ecom/contracts";
import {
  checkChannelHealth,
  createMetaChannels,
  instagramWebhookFields,
  isMetaApiError,
  metaConfigFromEnv,
  pageWebhookFields,
  parseMetaWebhook,
  type ChannelCredentials,
  type MetaApiError,
  type NormalizedEvent as MetaEvent,
} from "@ecom/channels";
import type { Logger, WorkerEnv } from "@ecom/shared";
import { contentText } from "../domain/serialize.js";
import { ChannelSendError, type ChannelConn, type ChannelErrorKind, type ChannelsPort, type HealthOutcome, type InboundAttachment, type NormalizedEvent } from "./channels.js";

/** Bangla button labels for product cards (the UI language of BD shoppers). */
const PRODUCT_LABELS = { order: "অর্ডার করুন", details: "বিস্তারিত", choose: "বেছে নিন" };

const WA_MEDIA_URL = /^https:\/\/graph\.facebook\.com\/(?:v\d+\.\d+\/)?(\d+)$/;

/** Pseudo-URL for a WhatsApp media id (media.rehost resolves it with the connection token). */
export function waMediaUrl(mediaId: string): string {
  return `https://graph.facebook.com/${mediaId}`;
}

function cred(conn: ChannelConn): ChannelCredentials {
  return { accessToken: conn.accessToken, externalId: conn.externalId, externalParentId: conn.externalParentId };
}

export function toSendError(err: MetaApiError): ChannelSendError {
  const map: Record<MetaApiError["kind"], ChannelErrorKind> = {
    token_invalid: "auth",
    permission: "auth",
    window_closed: "policy",
    thread_owned: "policy",
    recipient: "policy",
    rate_limited: "throttled",
    invalid_request: "invalid",
    unsupported: "invalid",
    temporary: "transient",
    timeout: "ambiguous",
    unknown: "invalid",
  };
  return new ChannelSendError(map[err.kind], err.shortCode, err.message, err.retryAfterMs);
}

function wrap(err: unknown): unknown {
  return isMetaApiError(err) ? toSendError(err) : err;
}

/** Maps @ecom/channels normalized events onto the worker's port events. */
export function mapEvent(e: MetaEvent): NormalizedEvent {
  const at = new Date(e.occurredAt);
  switch (e.kind) {
    case "message": {
      const attachments: InboundAttachment[] = e.media.map((m) => ({
        kind: m.kind,
        sourceUrl: m.url ?? (m.providerMediaId ? waMediaUrl(m.providerMediaId) : null),
        mimeType: m.mimeType,
        fileName: null,
        sizeBytes: null,
      }));
      const isEcho = e.direction === "outbound";
      const content: MessageContent = e.content;
      return {
        kind: "message",
        channel: e.channel,
        accountExternalId: e.accountId,
        customerExternalId: e.externalUserId,
        externalMessageId: e.externalMessageId,
        timestamp: at,
        isEcho,
        echoIsOwn: isEcho && e.origin === "app",
        echoOrigin: isEcho ? (e.origin ?? "other_app") : null,
        suppressAutomation: e.standby || e.historical,
        content,
        text: contentText(content),
        attachments,
        profile: e.profileName || e.username ? { name: e.profileName, username: e.username, avatarUrl: null } : null,
        replyToExternalId: e.replyToExternalId,
        postbackPayload: content.type === "postback" ? content.payload : null,
      };
    }
    case "status":
      return {
        kind: "status",
        channel: e.channel,
        accountExternalId: e.accountId,
        customerExternalId: e.externalUserId || null,
        externalMessageIds: e.externalMessageIds,
        watermark: e.watermark ? new Date(e.watermark) : null,
        status: e.status,
        timestamp: at,
        error: e.error ? { code: e.error.code, message: e.error.title ?? e.error.code } : null,
      };
    case "comment":
      return {
        kind: "comment",
        channel: e.channel,
        accountExternalId: e.accountId,
        verb: e.verb === "edit" ? "edited" : e.verb,
        commentExternalId: e.commentId,
        parentExternalId: e.parentCommentId,
        postExternalId: e.postId,
        postPermalink: e.permalink,
        postPreview: null,
        postThumbnailUrl: null,
        authorExternalId: e.authorId,
        authorName: e.authorName,
        text: e.text,
        createdAt: at,
        isOwn: e.isOwn,
      };
    case "template":
      return {
        kind: "template",
        channel: "whatsapp",
        accountExternalId: e.accountId,
        metaTemplateId: e.metaTemplateId,
        name: e.name,
        language: e.language,
        update: e.update,
        status: e.status,
        rawStatus: e.rawStatus,
        reason: e.reason,
        qualityRating: e.qualityRating,
        category: e.category,
        timestamp: at,
      };
    case "reaction":
      return { kind: "ignored", reason: "reaction" };
    case "account":
      return { kind: "ignored", reason: `account:${e.event}` };
  }
}

export function createChannelsPort(env: WorkerEnv, log: Logger): ChannelsPort {
  const meta = createMetaChannels(metaConfigFromEnv(env));
  const parseOpts = { appId: env.META_APP_ID || undefined, instagramAppId: env.INSTAGRAM_APP_ID || undefined };

  return {
    normalizeWebhook(_provider: WebhookProvider, body: unknown): NormalizedEvent[] {
      const parsed = parseMetaWebhook(body, parseOpts);
      if (!parsed) return [{ kind: "ignored", reason: "not_a_meta_webhook" }];
      if (Object.keys(parsed.ignored).length > 0) log.debug({ ignored: parsed.ignored }, "webhook items ignored by parser");
      return parsed.events.map(mapEvent);
    },

    async send(conn, req) {
      let content = req.content;
      if (content.type === "media") {
        content = { ...content, attachments: content.attachments.map((a) => (a.mediaAssetId && req.mediaUrls[a.mediaAssetId] ? { ...a, url: req.mediaUrls[a.mediaAssetId]! } : a)) };
      } else if (content.type === "template" && content.headerMediaAssetId) {
        content = { ...content, headerMediaUrl: req.mediaUrls[content.headerMediaAssetId] ?? null };
      }
      try {
        const res = await meta.adapter(conn.type).sendContent(cred(conn), { id: req.recipientExternalId }, content, {
          humanAgentTag: req.tag === "HUMAN_AGENT",
          locale: "bn",
          labels: PRODUCT_LABELS,
        });
        const id = res.externalMessageIds[0];
        if (!id) throw new ChannelSendError("ambiguous", "meta:no_message_id", "Meta returned no message id");
        return { externalId: id };
      } catch (err) {
        throw wrap(err);
      }
    },

    async sendTyping(conn, recipientExternalId, on) {
      const adapter = meta.adapter(conn.type);
      if (!adapter.capabilities.typing || conn.type === "whatsapp") return;
      try {
        await adapter.typing(cred(conn), { id: recipientExternalId }, on);
      } catch (err) {
        throw wrap(err);
      }
    },

    async replyToComment(conn, commentExternalId, text) {
      try {
        return { externalId: (await meta.adapter(conn.type).replyToComment(cred(conn), commentExternalId, text)).externalId };
      } catch (err) {
        throw wrap(err);
      }
    },

    async sendPrivateReply(conn, commentExternalId, text) {
      try {
        const res = await meta.adapter(conn.type).privateReply(cred(conn), commentExternalId, text);
        const id = res.externalMessageIds[0];
        if (!id) throw new ChannelSendError("ambiguous", "meta:no_message_id", "Meta returned no message id");
        return { externalId: id, recipientExternalId: res.recipientId };
      } catch (err) {
        throw wrap(err);
      }
    },

    async hideComment(conn, commentExternalId, hidden) {
      try {
        await meta.adapter(conn.type).hideComment(cred(conn), commentExternalId, hidden);
      } catch (err) {
        throw wrap(err);
      }
    },

    async getUserProfile(conn, externalUserId) {
      const adapter = meta.adapter(conn.type);
      if (!adapter.capabilities.profile) return null;
      try {
        const p = await adapter.fetchProfile(cred(conn), externalUserId);
        if (!p) return null;
        const name = p.name ?? ([p.firstName, p.lastName].filter(Boolean).join(" ") || null);
        return { name, username: p.username, avatarUrl: p.pictureUrl };
      } catch (err) {
        throw wrap(err);
      }
    },

    async checkHealth(conn, info): Promise<HealthOutcome> {
      const subscribeFields =
        conn.type === "instagram"
          ? instagramWebhookFields(info.features.comments)
          : conn.type === "whatsapp"
            ? []
            : pageWebhookFields({ messenger: info.features.messaging, comments: info.features.comments });
      const s = conn.settings;
      const outcome = await checkChannelHealth(meta.oauth, {
        type: conn.type,
        externalId: conn.externalId,
        externalParentId: conn.externalParentId,
        accessToken: conn.accessToken,
        scopes: info.scopes,
        tokenExpiresAt: info.tokenExpiresAt,
        lastEventAt: info.lastEventAt,
        lastErrorAt: info.lastErrorAt,
        lastError: info.lastError,
        subscribeFields,
        autoResubscribe: true,
        ...(conn.type === "whatsapp"
          ? {
              whatsapp: {
                coexistence: s["coexistence"] === true,
                pendingRegistrationPin: typeof s["pendingRegistrationPin"] === "string" ? (s["pendingRegistrationPin"] as string) : null,
              },
            }
          : {}),
      });
      return {
        health: outcome.health,
        tokenValid: outcome.tokenValid,
        webhookSubscribed: outcome.webhookSubscribed,
        resubscribed: outcome.resubscribed,
        tokenExpiresAt: outcome.tokenExpiresAt,
        refreshedToken: outcome.refreshedToken,
        whatsappPhone: outcome.whatsappPhone ? { ...outcome.whatsappPhone } : null,
      };
    },

    async listWhatsAppTemplates(conn) {
      try {
        return await meta.whatsapp.listAllTemplates(cred(conn));
      } catch (err) {
        throw wrap(err);
      }
    },

    async downloadMedia(conn, sourceUrl, maxBytes) {
      const wa = WA_MEDIA_URL.exec(sourceUrl);
      try {
        if (wa && conn && conn.type === "whatsapp") {
          const resolved = await meta.whatsapp.resolveMedia(cred(conn), wa[1]!);
          const dl = await meta.whatsapp.downloadMedia(cred(conn), resolved.url, maxBytes);
          return { body: Buffer.from(dl.body), mimeType: dl.mimeType ?? resolved.mimeType };
        }
        return await fetchPublicMedia(sourceUrl, maxBytes);
      } catch (err) {
        throw wrap(err);
      }
    },
  };
}

/** Downloads a public (expiring) CDN url with a size cap. 403/404/410 = expired: permanent failure. */
async function fetchPublicMedia(url: string, maxBytes: number): Promise<{ body: Buffer; mimeType: string | null }> {
  let res: Response;
  try {
    res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(60_000) });
  } catch (err) {
    throw new ChannelSendError("transient", "media:network", (err as Error).message);
  }
  if (!res.ok) {
    const permanent = res.status === 403 || res.status === 404 || res.status === 410;
    throw new ChannelSendError(permanent ? "invalid" : "transient", permanent ? "media_expired" : `media:http_${res.status}`, `media download HTTP ${res.status}`);
  }
  const declared = Number(res.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw new ChannelSendError("invalid", "media_too_large", `media too large (${declared} bytes)`);
  if (!res.body) throw new ChannelSendError("transient", "media:empty", "empty media body");
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    total += chunk.byteLength;
    if (total > maxBytes) throw new ChannelSendError("invalid", "media_too_large", `media exceeds ${maxBytes} bytes`);
    chunks.push(Buffer.from(chunk));
  }
  return { body: Buffer.concat(chunks), mimeType: res.headers.get("content-type") };
}
