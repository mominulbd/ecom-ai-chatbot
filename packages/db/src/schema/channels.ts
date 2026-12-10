import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { ChannelHealth, WaTemplateComponents } from "@ecom/contracts";
import { createdAt, pk, timestamps, tsz } from "./_helpers.js";
import { channelStatus, channelType, dataDeletionSource, dataDeletionStatus, waTemplateCategory, waTemplateStatus, webhookProvider, webhookStatus } from "./enums.js";
import { users } from "./auth.js";
import { workspaces } from "./tenancy.js";

/**
 * One row per connected channel:
 * - messenger:   externalId = Page id
 * - fb_comments: externalId = Page id (same token as messenger, separate toggle/health)
 * - instagram:   externalId = IG professional account id (IG Login), externalParentId = linked Page id if any
 * - whatsapp:    externalId = phone_number_id, externalParentId = WABA id
 * Tokens are envelope-encrypted (@ecom/shared/crypto, AAD = channelTokenAad(workspaceId, id)).
 */
export const channelConnections = pgTable(
  "channel_connections",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    type: channelType("type").notNull(),
    status: channelStatus("status").notNull().default("active"),
    name: text("name").notNull(),
    externalId: text("external_id").notNull(),
    externalParentId: text("external_parent_id"),
    username: text("username"),
    pictureUrl: text("picture_url"),
    encryptedToken: text("encrypted_token"),
    tokenExpiresAt: tsz("token_expires_at"),
    scopes: text("scopes").array().notNull().default(sql`'{}'::text[]`),
    aiEnabled: boolean("ai_enabled").notNull().default(true),
    webhookSubscribed: boolean("webhook_subscribed").notNull().default(false),
    /** Latest ChannelHealth snapshot (contracts shape). */
    health: jsonb("health").$type<ChannelHealth>(),
    lastEventAt: tsz("last_event_at"),
    lastError: text("last_error"),
    lastErrorAt: tsz("last_error_at"),
    /** Channel-specific settings (WA coexistence flag, quality, tier, IG message access...). */
    settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
    connectedBy: uuid("connected_by").references(() => users.id, { onDelete: "set null" }),
    connectedAt: tsz("connected_at").notNull().defaultNow(),
    disconnectedAt: tsz("disconnected_at"),
    ...timestamps(),
  },
  (t) => [
    index("channel_ws_idx").on(t.workspaceId, t.type),
    /** An external account can be live in only one workspace at a time. */
    uniqueIndex("channel_external_live_uq")
      .on(t.type, t.externalId)
      .where(sql`${t.disconnectedAt} is null`),
    index("channel_external_idx").on(t.externalId),
  ],
);

/**
 * WhatsApp message templates (one row per connection + name + language). Templates belong to the WABA on Meta's side;
 * the row is tied to the phone-number connection it was created or synced through. Kept up to date by
 * message_template_status_update / message_template_quality_update webhooks and a periodic sync.
 * `components` is the contracts WaTemplateComponents shape (not Meta's raw JSON).
 */
export const whatsappTemplates = pgTable(
  "whatsapp_templates",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    channelConnectionId: uuid("channel_connection_id")
      .notNull()
      .references(() => channelConnections.id, { onDelete: "cascade" }),
    wabaId: text("waba_id").notNull(),
    metaTemplateId: text("meta_template_id").notNull(),
    name: text("name").notNull(),
    language: text("language").notNull(),
    category: waTemplateCategory("category").notNull(),
    status: waTemplateStatus("status").notNull().default("PENDING"),
    rejectedReason: text("rejected_reason"),
    /** GREEN | YELLOW | RED | UNKNOWN */
    qualityRating: text("quality_rating").notNull().default("UNKNOWN"),
    components: jsonb("components").$type<WaTemplateComponents>().notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    statusUpdatedAt: tsz("status_updated_at"),
    lastSyncedAt: tsz("last_synced_at"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("wa_template_conn_name_lang_uq").on(t.channelConnectionId, t.name, t.language),
    index("wa_template_ws_conn_status_idx").on(t.workspaceId, t.channelConnectionId, t.status),
    /** Webhook lookups (cross-tenant, by Meta id). */
    index("wa_template_meta_id_idx").on(t.metaTemplateId),
  ],
);

/**
 * Raw webhook store (source of truth for replay). Written by apps/ingest before acking Meta.
 * Platform table (workspace resolved later by the normalizer): no RLS.
 * dedupe_key = sha256(provider + raw body) -> exact redelivery is ignored (ON CONFLICT DO NOTHING).
 */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: pk(),
    provider: webhookProvider("provider").notNull(),
    object: text("object"),
    dedupeKey: text("dedupe_key").notNull(),
    signatureOk: boolean("signature_ok").notNull(),
    body: jsonb("body").notNull(),
    status: webhookStatus("status").notNull().default("received"),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    workspaceId: uuid("workspace_id"),
    receivedAt: tsz("received_at").notNull().defaultNow(),
    lastAttemptAt: tsz("last_attempt_at"),
    processedAt: tsz("processed_at"),
  },
  (t) => [
    uniqueIndex("webhook_dedupe_uq").on(t.dedupeKey),
    index("webhook_status_idx").on(t.status, t.receivedAt),
    index("webhook_received_brin").using("brin", t.receivedAt),
  ],
);

/** Meta data-deletion / deauthorize callbacks and tenant deletion requests (App Review requirement). */
export const dataDeletionRequests = pgTable(
  "data_deletion_requests",
  {
    id: pk(),
    source: dataDeletionSource("source").notNull(),
    providerUserId: text("provider_user_id"),
    workspaceId: uuid("workspace_id"),
    confirmationCode: text("confirmation_code").notNull(),
    status: dataDeletionStatus("status").notNull().default("received"),
    payload: jsonb("payload").$type<Record<string, unknown>>(),
    error: text("error"),
    createdAt: createdAt(),
    completedAt: tsz("completed_at"),
  },
  (t) => [uniqueIndex("data_deletion_code_uq").on(t.confirmationCode)],
);
