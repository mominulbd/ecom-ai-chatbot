/**
 * @ecom/channels — Meta channel adapters behind the ChannelAdapter interface.
 *
 *   const meta = createMetaChannels(metaConfigFromEnv(env));
 *   const parsed = parseMetaWebhook(body, { appId: env.META_APP_ID });      // ingest/worker normalization
 *   await meta.adapter("messenger").sendText({ accessToken, externalId: pageId }, { id: psid }, "ধন্যবাদ!");
 *   await meta.oauth.subscribePage(pageId, pageToken, pageWebhookFields({ messenger: true, comments: true }));
 *   const outcome = await checkChannelHealth(meta.oauth, { ...connection, accessToken });
 *
 * Errors: every Meta failure is a MetaApiError (kind token_invalid | window_closed | rate_limited | ...).
 * Text limits: Messenger 2000 chars, Instagram 1000 UTF-8 bytes, WhatsApp 4096 chars (split automatically).
 */
import type { ChannelType } from "@ecom/contracts";
import { FacebookCommentsAdapter } from "./adapters/fb-comments.js";
import { InstagramAdapter } from "./adapters/instagram.js";
import { MessengerAdapter } from "./adapters/messenger.js";
import type { ChannelAdapter } from "./adapters/types.js";
import { WhatsAppAdapter } from "./adapters/whatsapp.js";
import { GraphClient, type MetaConfig } from "./graph.js";
import { MetaOAuth } from "./oauth.js";

export * from "./errors.js";
export * from "./events.js";
export * from "./format.js";
export * from "./graph.js";
export * from "./webhook.js";
export * from "./oauth.js";
export * from "./health.js";
export * from "./templates.js";
export * from "./adapters/types.js";
export { MessengerAdapter } from "./adapters/messenger.js";
export { InstagramAdapter } from "./adapters/instagram.js";
export { FacebookCommentsAdapter } from "./adapters/fb-comments.js";
export { WhatsAppAdapter, TEMPLATE_FIELDS, type CreateTemplateInput, type CreateTemplateResult, type SendTemplateInput, type TemplatePage } from "./adapters/whatsapp.js";

export interface MetaChannels {
  graph: GraphClient;
  oauth: MetaOAuth;
  messenger: MessengerAdapter;
  instagram: InstagramAdapter;
  whatsapp: WhatsAppAdapter;
  fbComments: FacebookCommentsAdapter;
  /** Adapter for a channel_connections.type. */
  adapter(type: ChannelType): ChannelAdapter;
}

export function createMetaChannels(config: MetaConfig): MetaChannels {
  const graph = new GraphClient(config);
  const messenger = new MessengerAdapter(graph);
  const instagram = new InstagramAdapter(graph);
  const whatsapp = new WhatsAppAdapter(graph);
  const fbComments = new FacebookCommentsAdapter(graph);
  const byType: Record<ChannelType, ChannelAdapter> = { messenger, instagram, whatsapp, fb_comments: fbComments };
  return {
    graph,
    oauth: new MetaOAuth(graph),
    messenger,
    instagram,
    whatsapp,
    fbComments,
    adapter: (type) => byType[type],
  };
}
