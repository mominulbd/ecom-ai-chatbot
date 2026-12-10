import { z } from "zod";
import { ChannelStatus, ChannelType, Id, IsoDateTime } from "./common.js";

export const HealthLevel = z.enum(["healthy", "at_risk", "broken"]);
export type HealthLevel = z.infer<typeof HealthLevel>;

export const HealthCheckKey = z.enum([
  "token_valid",
  "webhook_subscribed",
  "permissions",
  "recent_events",
  "send_errors",
  "ig_message_access",
  "wa_quality",
  "wa_coexistence",
  "business_agent_conflict",
]);
export type HealthCheckKey = z.infer<typeof HealthCheckKey>;

export const HealthCheck = z.object({
  key: HealthCheckKey,
  status: z.enum(["ok", "warn", "fail", "unknown"]),
  /** i18n key suffix for the explanation, e.g. "channels.health.token_expired". */
  messageKey: z.string().nullable(),
  detail: z.string().nullable(),
  checkedAt: IsoDateTime.nullable(),
});
export type HealthCheck = z.infer<typeof HealthCheck>;

export const ChannelHealth = z.object({
  level: HealthLevel,
  checks: z.array(HealthCheck),
  lastEventAt: IsoDateTime.nullable(),
  lastErrorAt: IsoDateTime.nullable(),
  lastError: z.string().nullable(),
  /** WhatsApp only. */
  whatsapp: z
    .object({
      qualityRating: z.enum(["GREEN", "YELLOW", "RED", "UNKNOWN"]),
      messagingTier: z.string().nullable(),
      coexistence: z.boolean(),
      displayPhoneNumber: z.string().nullable(),
    })
    .nullable(),
  checkedAt: IsoDateTime.nullable(),
});
export type ChannelHealth = z.infer<typeof ChannelHealth>;

export const ChannelConnection = z.object({
  id: Id,
  type: ChannelType,
  status: ChannelStatus,
  name: z.string(),
  /** Technical external id (page id / IG user id / phone number id). Latin always. */
  externalId: z.string(),
  username: z.string().nullable(),
  pictureUrl: z.string().nullable(),
  aiEnabled: z.boolean(),
  health: ChannelHealth,
  connectedAt: IsoDateTime,
  connectedBy: z.object({ id: Id, name: z.string() }).nullable(),
});
export type ChannelConnection = z.infer<typeof ChannelConnection>;

export const ChannelsResponse = z.object({ items: z.array(ChannelConnection) });
export type ChannelsResponse = z.infer<typeof ChannelsResponse>;

export const ChannelParams = z.object({ channelId: Id });

/** PATCH /channels/:channelId */
export const UpdateChannelBody = z.object({
  aiEnabled: z.boolean().optional(),
  name: z.string().trim().min(1).max(120).optional(),
});
export type UpdateChannelBody = z.infer<typeof UpdateChannelBody>;

/* ------------------------- Facebook Page (FLB) ----------------------------- */

/** POST /channels/facebook/oauth/start -> URL to open (Facebook Login for Business). */
export const OAuthStartBody = z.object({
  /** Where the web app wants to land after the callback (relative path). */
  returnTo: z.string().startsWith("/").default("/channels"),
});
export type OAuthStartBody = z.infer<typeof OAuthStartBody>;
export const OAuthStartResponse = z.object({ url: z.url(), state: z.string() });
export type OAuthStartResponse = z.infer<typeof OAuthStartResponse>;

/** POST /channels/facebook/oauth/callback — exchanges the code, lists Pages the user granted. */
export const OAuthCallbackBody = z.object({ code: z.string().min(1), state: z.string().min(1) });
export type OAuthCallbackBody = z.infer<typeof OAuthCallbackBody>;

export const FacebookPageOption = z.object({
  pageId: z.string(),
  name: z.string(),
  pictureUrl: z.string().nullable(),
  category: z.string().nullable(),
  /** Connected to this workspace already. */
  alreadyConnected: z.boolean(),
  /** Connected to another workspace (cannot connect). */
  connectedElsewhere: z.boolean(),
  /** Linked Instagram professional account, if any. */
  instagram: z.object({ igUserId: z.string(), username: z.string() }).nullable(),
  missingPermissions: z.array(z.string()),
});
export type FacebookPageOption = z.infer<typeof FacebookPageOption>;

export const FacebookPagesResponse = z.object({
  /** Short-lived server-side handle holding the user token (never sent to the client). */
  connectSessionId: z.string(),
  pages: z.array(FacebookPageOption),
});
export type FacebookPagesResponse = z.infer<typeof FacebookPagesResponse>;

/** POST /channels/facebook/pages — connect selected Pages (creates messenger + optional fb_comments connections). */
export const ConnectFacebookPagesBody = z.object({
  connectSessionId: z.string(),
  pageIds: z.array(z.string()).min(1).max(10),
  enableComments: z.boolean().default(true),
});
export type ConnectFacebookPagesBody = z.infer<typeof ConnectFacebookPagesBody>;

/* -------------------------- Instagram (IG Login) --------------------------- */

/** POST /channels/instagram/oauth/start uses OAuthStartBody/Response; callback: */
export const ConnectInstagramBody = OAuthCallbackBody.extend({
  /** Also handle IG post comments. */
  enableComments: z.boolean().default(true),
});
export type ConnectInstagramBody = z.infer<typeof ConnectInstagramBody>;

/* ------------------- WhatsApp Embedded Signup (Coexistence) ---------------- */

/** POST /channels/whatsapp/embedded-signup — payload captured by the ES JS SDK session-info listener. */
export const WhatsAppEmbeddedSignupBody = z.object({
  code: z.string().min(1),
  wabaId: z.string().min(1),
  phoneNumberId: z.string().min(1),
  /** True when the merchant onboarded an existing WhatsApp Business app number (Coexistence). */
  coexistence: z.boolean(),
  businessId: z.string().optional(),
});
export type WhatsAppEmbeddedSignupBody = z.infer<typeof WhatsAppEmbeddedSignupBody>;

export const ConnectResult = z.object({ items: z.array(ChannelConnection) });
export type ConnectResult = z.infer<typeof ConnectResult>;

/* ------------------------- Meta platform callbacks ------------------------- */

/** POST /meta/data-deletion (public, form-encoded signed_request from Meta). */
export const MetaSignedRequestBody = z.object({ signed_request: z.string().min(1) });
export type MetaSignedRequestBody = z.infer<typeof MetaSignedRequestBody>;
/** Response format required by Meta. */
export const MetaDataDeletionResponse = z.object({ url: z.url(), confirmation_code: z.string() });
export type MetaDataDeletionResponse = z.infer<typeof MetaDataDeletionResponse>;

/** GET /meta/data-deletion/status?code= (public status page data). */
export const DataDeletionStatusQuery = z.object({ code: z.string().min(4).max(64) });
export const DataDeletionStatusResponse = z.object({
  confirmationCode: z.string(),
  status: z.enum(["received", "processing", "completed", "failed"]),
  requestedAt: IsoDateTime,
  completedAt: IsoDateTime.nullable(),
});
export type DataDeletionStatusResponse = z.infer<typeof DataDeletionStatusResponse>;
