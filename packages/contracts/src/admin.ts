import { z } from "zod";
import {
  ChannelStatus,
  ChannelType,
  DateRangeQuery,
  Id,
  IsoDate,
  IsoDateTime,
  LocalizedText,
  MemberRole,
  PageQuery,
  PlatformRole,
  page,
} from "./common.js";
import { ChannelHealth, HealthLevel } from "./channels.js";
import { BusinessType } from "./workspaces.js";
import { Tutorial, TutorialCategory } from "./home.js";

/**
 * Platform admin console (/api/v1/admin/*). English UI. Requires a platform_admins row.
 * No customer message content in list views (privacy rule, product plan §6.1).
 */

export const AdminOverview = z.object({
  tenants: z.object({ total: z.number().int(), active7d: z.number().int(), suspended: z.number().int(), newToday: z.number().int() }),
  channels: z.object({ total: z.number().int(), broken: z.number().int(), atRisk: z.number().int(), disconnects24h: z.number().int() }),
  webhooks: z.object({ failed24h: z.number().int(), lagSec: z.number().nullable() }),
  ai: z.object({ repliesToday: z.number().int(), costTodayUsd: z.number(), costMonthUsd: z.number() }),
  whatsappSignups7d: z.object({ used: z.number().int(), cap: z.number().int() }),
});
export type AdminOverview = z.infer<typeof AdminOverview>;

/* --------------------------------- Tenants --------------------------------- */

export const AdminTenantListItem = z.object({
  workspaceId: Id,
  name: z.string(),
  slug: z.string(),
  status: z.enum(["active", "suspended"]),
  plan: z.string(),
  owner: z.object({ id: Id, name: z.string(), email: z.string() }).nullable(),
  memberCount: z.number().int(),
  channels: z.array(z.object({ type: ChannelType, level: HealthLevel })),
  aiReplies30d: z.number().int(),
  aiCost30dUsd: z.number(),
  lastActiveAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
});
export type AdminTenantListItem = z.infer<typeof AdminTenantListItem>;

export const AdminTenantListQuery = PageQuery.extend({
  /** Name, slug, owner email/phone, Page id, IG id, WABA id, phone number id. */
  q: z.string().trim().max(120).optional(),
  status: z.enum(["active", "suspended"]).optional(),
  health: HealthLevel.optional(),
  hasWhatsapp: z.stringbool().optional(),
  sort: z.enum(["created_desc", "last_active_desc", "ai_cost_desc"]).default("created_desc"),
});
export type AdminTenantListQuery = z.infer<typeof AdminTenantListQuery>;
export const AdminTenantPage = page(AdminTenantListItem);
export type AdminTenantPage = z.infer<typeof AdminTenantPage>;

export const TenantParams = z.object({ workspaceId: Id });

export const AdminTenantDetail = z.object({
  workspace: z.object({
    id: Id,
    name: z.string(),
    slug: z.string(),
    status: z.enum(["active", "suspended"]),
    plan: z.string(),
    businessType: BusinessType.nullable(),
    phone: z.string().nullable(),
    createdAt: IsoDateTime,
    suspendedReason: z.string().nullable(),
  }),
  members: z.array(
    z.object({
      userId: Id,
      name: z.string(),
      email: z.string(),
      role: MemberRole,
      lastLoginAt: IsoDateTime.nullable(),
      joinedAt: IsoDateTime,
    }),
  ),
  channels: z.array(
    z.object({ id: Id, type: ChannelType, status: ChannelStatus, name: z.string(), externalId: z.string(), health: ChannelHealth }),
  ),
  usage: z.object({
    aiReplies30d: z.number().int(),
    aiCost30dUsd: z.number(),
    conversations30d: z.number().int(),
    orders30d: z.number().int(),
    products: z.number().int(),
    knowledgeItems: z.number().int(),
  }),
  flags: z.array(z.object({ key: z.string(), enabled: z.boolean(), overridden: z.boolean() })),
});
export type AdminTenantDetail = z.infer<typeof AdminTenantDetail>;

/** POST /admin/tenants/:workspaceId/suspend | /reactivate — reason required, audited. */
export const AdminReasonBody = z.object({ reason: z.string().trim().min(5).max(500) });
export type AdminReasonBody = z.infer<typeof AdminReasonBody>;

/* ------------------------------- Impersonation ----------------------------- */

/** POST /admin/tenants/:workspaceId/impersonate */
export const StartImpersonationBody = z.object({
  reason: z.string().trim().min(5).max(500),
  ticketRef: z.string().trim().max(120).optional(),
  /** "write" requires super_admin. */
  mode: z.enum(["read_only", "write"]).default("read_only"),
  durationMin: z.union([z.literal(15), z.literal(30), z.literal(60)]).default(30),
});
export type StartImpersonationBody = z.infer<typeof StartImpersonationBody>;

export const Impersonation = z.object({
  id: Id,
  admin: z.object({ id: Id, name: z.string(), email: z.string() }),
  workspaceId: Id,
  workspaceName: z.string(),
  mode: z.enum(["read_only", "write"]),
  reason: z.string(),
  ticketRef: z.string().nullable(),
  startedAt: IsoDateTime,
  expiresAt: IsoDateTime,
  endedAt: IsoDateTime.nullable(),
});
export type Impersonation = z.infer<typeof Impersonation>;
export const ImpersonationsResponse = z.object({ items: z.array(Impersonation) });
export type ImpersonationsResponse = z.infer<typeof ImpersonationsResponse>;
export const ImpersonationParams = z.object({ impersonationId: Id });

/* ------------------------------ Channel health ----------------------------- */

export const AdminChannelHealthItem = z.object({
  id: Id,
  workspaceId: Id,
  workspaceName: z.string(),
  type: ChannelType,
  status: ChannelStatus,
  name: z.string(),
  externalId: z.string(),
  health: ChannelHealth,
  connectedAt: IsoDateTime,
});
export type AdminChannelHealthItem = z.infer<typeof AdminChannelHealthItem>;
export const AdminChannelHealthQuery = PageQuery.extend({
  level: HealthLevel.optional(),
  type: ChannelType.optional(),
  workspaceId: Id.optional(),
});
export type AdminChannelHealthQuery = z.infer<typeof AdminChannelHealthQuery>;
export const AdminChannelHealthPage = page(AdminChannelHealthItem);
export type AdminChannelHealthPage = z.infer<typeof AdminChannelHealthPage>;
export const AdminChannelParams = z.object({ channelId: Id });

/* ----------------------- Webhook + delivery failures ----------------------- */

export const WebhookProvider = z.enum(["meta_page", "meta_instagram", "meta_whatsapp"]);
export type WebhookProvider = z.infer<typeof WebhookProvider>;

export const WebhookFailure = z.object({
  id: Id,
  provider: WebhookProvider,
  object: z.string().nullable(),
  workspaceId: Id.nullable(),
  workspaceName: z.string().nullable(),
  status: z.enum(["failed", "ignored"]),
  attempts: z.number().int(),
  error: z.string().nullable(),
  receivedAt: IsoDateTime,
  lastAttemptAt: IsoDateTime.nullable(),
});
export type WebhookFailure = z.infer<typeof WebhookFailure>;
export const WebhookFailureQuery = PageQuery.extend({
  provider: WebhookProvider.optional(),
  workspaceId: Id.optional(),
  status: z.enum(["failed", "ignored"]).optional(),
});
export type WebhookFailureQuery = z.infer<typeof WebhookFailureQuery>;
export const WebhookFailurePage = page(WebhookFailure);
export type WebhookFailurePage = z.infer<typeof WebhookFailurePage>;
export const WebhookEventParams = z.object({ eventId: Id });
/** POST /admin/webhook-failures/replay */
export const ReplayWebhooksBody = z.object({ ids: z.array(Id).min(1).max(500) });
export type ReplayWebhooksBody = z.infer<typeof ReplayWebhooksBody>;
export const ReplayWebhooksResponse = z.object({ enqueued: z.number().int() });
export type ReplayWebhooksResponse = z.infer<typeof ReplayWebhooksResponse>;

export const DeliveryFailure = z.object({
  messageId: Id,
  workspaceId: Id,
  workspaceName: z.string(),
  channel: ChannelType,
  channelConnectionId: Id,
  status: z.enum(["failed", "unknown"]),
  errorCode: z.string().nullable(),
  errorMessage: z.string().nullable(),
  /** Plain-language explanation of known Meta error codes. */
  explanation: z.string().nullable(),
  senderType: z.enum(["ai", "agent", "system"]),
  createdAt: IsoDateTime,
});
export type DeliveryFailure = z.infer<typeof DeliveryFailure>;
export const DeliveryFailureQuery = PageQuery.extend({
  channel: ChannelType.optional(),
  workspaceId: Id.optional(),
  errorCode: z.string().optional(),
});
export type DeliveryFailureQuery = z.infer<typeof DeliveryFailureQuery>;
export const DeliveryFailurePage = page(DeliveryFailure);
export type DeliveryFailurePage = z.infer<typeof DeliveryFailurePage>;

/* ---------------------------------- AI cost -------------------------------- */

export const AiCostQuery = DateRangeQuery.extend({
  workspaceId: Id.optional(),
  groupBy: z.enum(["workspace", "model", "day"]).default("workspace"),
});
export type AiCostQuery = z.infer<typeof AiCostQuery>;
export const AiCostRow = z.object({
  key: z.string(),
  label: z.string(),
  aiReplies: z.number().int(),
  calls: z.number().int(),
  inputTokens: z.number().int(),
  outputTokens: z.number().int(),
  cachedInputTokens: z.number().int(),
  costUsd: z.number(),
  /** Converted at USD_TO_BDT_RATE, poisha. */
  costBdtMinor: z.number().int(),
});
export type AiCostRow = z.infer<typeof AiCostRow>;
export const AiCostReport = z.object({
  from: IsoDate,
  to: IsoDate,
  groupBy: z.enum(["workspace", "model", "day"]),
  usdToBdtRate: z.number(),
  rows: z.array(AiCostRow),
  totals: AiCostRow.omit({ key: true, label: true }),
});
export type AiCostReport = z.infer<typeof AiCostReport>;

/* ------------------------------- Feature flags ----------------------------- */

export const FeatureFlag = z.object({
  key: z.string(),
  description: z.string(),
  enabled: z.boolean(),
  rolloutPercent: z.number().int().min(0).max(100),
  isKillSwitch: z.boolean(),
  overrides: z.array(z.object({ workspaceId: Id, workspaceName: z.string(), enabled: z.boolean(), reason: z.string().nullable() })),
  updatedAt: IsoDateTime,
});
export type FeatureFlag = z.infer<typeof FeatureFlag>;
export const FeatureFlagsResponse = z.object({ items: z.array(FeatureFlag) });
export type FeatureFlagsResponse = z.infer<typeof FeatureFlagsResponse>;
export const FlagKey = z.string().regex(/^[a-z0-9_.]{2,64}$/);
export const FlagParams = z.object({ key: FlagKey });
export const FlagOverrideParams = z.object({ key: FlagKey, workspaceId: Id });

/** PUT /admin/feature-flags/:key — create or update. */
export const UpsertFeatureFlagBody = z.object({
  description: z.string().trim().max(300).default(""),
  enabled: z.boolean(),
  rolloutPercent: z.int().min(0).max(100).default(100),
  isKillSwitch: z.boolean().default(false),
});
export type UpsertFeatureFlagBody = z.infer<typeof UpsertFeatureFlagBody>;
/** PUT /admin/feature-flags/:key/overrides/:workspaceId */
export const SetFlagOverrideBody = z.object({ enabled: z.boolean(), reason: z.string().trim().max(300).optional() });
export type SetFlagOverrideBody = z.infer<typeof SetFlagOverrideBody>;

/** Well-known flags (seeded). */
export const FLAGS = {
  aiRepliesGlobal: "ai.replies.enabled",
  aiRepliesWhatsapp: "ai.replies.whatsapp",
  commentAutomation: "comments.automation",
  voiceNotes: "ai.voice_notes",
  instagramChannel: "channels.instagram",
  whatsappChannel: "channels.whatsapp",
} as const;

/* ------------------------------ Platform admins ---------------------------- */

export const PlatformAdmin = z.object({
  userId: Id,
  name: z.string(),
  email: z.string(),
  role: PlatformRole,
  createdAt: IsoDateTime,
  lastLoginAt: IsoDateTime.nullable(),
});
export type PlatformAdmin = z.infer<typeof PlatformAdmin>;
export const PlatformAdminsResponse = z.object({ items: z.array(PlatformAdmin) });
export type PlatformAdminsResponse = z.infer<typeof PlatformAdminsResponse>;
/** POST /admin/admins — user must already have an account. super_admin only. */
export const AddPlatformAdminBody = z.object({ email: z.email(), role: PlatformRole });
export type AddPlatformAdminBody = z.infer<typeof AddPlatformAdminBody>;
export const PlatformAdminParams = z.object({ userId: Id });

/* --------------------------------- Audit ----------------------------------- */

export const AdminAuditQuery = PageQuery.extend({
  workspaceId: Id.optional(),
  actorId: Id.optional(),
  action: z.string().optional(),
});
export type AdminAuditQuery = z.infer<typeof AdminAuditQuery>;
export const AdminAuditEntry = z.object({
  id: Id,
  workspaceId: Id.nullable(),
  workspaceName: z.string().nullable(),
  actor: z.object({ id: Id, name: z.string(), email: z.string().nullable() }).nullable(),
  actorType: z.string(),
  action: z.string(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  reason: z.string().nullable(),
  diff: z.record(z.string(), z.unknown()).nullable(),
  ip: z.string().nullable(),
  createdAt: IsoDateTime,
});
export type AdminAuditEntry = z.infer<typeof AdminAuditEntry>;
export const AdminAuditPage = page(AdminAuditEntry);
export type AdminAuditPage = z.infer<typeof AdminAuditPage>;

/* ------------------------------ Tutorials CMS ------------------------------ */

export const AdminTutorial = Tutorial.extend({ status: z.enum(["draft", "published", "archived"]), updatedAt: IsoDateTime });
export type AdminTutorial = z.infer<typeof AdminTutorial>;
export const AdminTutorialsResponse = z.object({ items: z.array(AdminTutorial) });
export type AdminTutorialsResponse = z.infer<typeof AdminTutorialsResponse>;
export const UpsertTutorialBody = z.object({
  slug: z.string().regex(/^[a-z0-9-]{2,80}$/),
  title: LocalizedText,
  description: LocalizedText,
  category: TutorialCategory,
  videoProvider: z.enum(["youtube", "bunny", "url"]),
  videoUrl: z.url(),
  thumbnailUrl: z.url().nullable().optional(),
  durationSec: z.int().min(1).max(3600),
  position: z.int().min(0).default(0),
  placementKey: z.string().max(80).nullable().optional(),
  status: z.enum(["draft", "published", "archived"]).default("draft"),
  isNewUntil: IsoDateTime.nullable().optional(),
});
export type UpsertTutorialBody = z.infer<typeof UpsertTutorialBody>;
export const TutorialParams = z.object({ tutorialId: Id });

/* ----------------------------- Data deletion log --------------------------- */

export const DataDeletionRequest = z.object({
  id: Id,
  source: z.enum(["meta_callback", "meta_deauthorize", "tenant_request"]),
  providerUserId: z.string().nullable(),
  confirmationCode: z.string(),
  status: z.enum(["received", "processing", "completed", "failed"]),
  createdAt: IsoDateTime,
  completedAt: IsoDateTime.nullable(),
});
export type DataDeletionRequest = z.infer<typeof DataDeletionRequest>;
export const DataDeletionPage = page(DataDeletionRequest);
export type DataDeletionPage = z.infer<typeof DataDeletionPage>;

/* ----------------------------- delivery retry ----------------------------- */

/**
 * POST /admin/delivery-failures/:messageId/retry. Only `failed` sends are retried; `unknown` sends (timeout,
 * maybe delivered) are refused with CONFLICT unless `confirmUnknown: true`, because a blind retry may double-send.
 */
export const DeliveryRetryParams = z.object({ messageId: Id });
export type DeliveryRetryParams = z.infer<typeof DeliveryRetryParams>;
export const DeliveryRetryBody = z.object({ confirmUnknown: z.boolean().default(false) }).default({ confirmUnknown: false });
export type DeliveryRetryBody = z.infer<typeof DeliveryRetryBody>;
export const DeliveryRetryResponse = z.object({ messageId: Id, status: z.literal("queued"), jobId: z.string() });
export type DeliveryRetryResponse = z.infer<typeof DeliveryRetryResponse>;
