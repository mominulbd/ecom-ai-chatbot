export * from "./enums.js";
export * from "./auth.js";
export * from "./tenancy.js";
export * from "./channels.js";
export * from "./inbox.js";
export * from "./commerce.js";
export * from "./ai.js";
export * from "./platform.js";
export * from "./relations.js";

/**
 * Tables protected by row-level security (tenant tables). Must match the RLS migrations (0002_rls_policies.sql + later *_rls.sql).
 * Global/platform tables (users, sessions, accounts, verifications, workspaces, members, invitations,
 * platform_admins, impersonation_sessions, webhook_events, data_deletion_requests, model_prices,
 * feature_flags, feature_flag_overrides, tutorials) are NOT in this list: access is enforced in code.
 */
export const RLS_TABLES = [
  "audit_logs",
  "workspace_sequences",
  "channel_connections",
  "contacts",
  "contact_identities",
  "conversations",
  "messages",
  "notes",
  "tags",
  "conversation_tags",
  "comments",
  "media_assets",
  "products",
  "product_variants",
  "product_images",
  "delivery_zones",
  "orders",
  "order_items",
  "order_events",
  "knowledge_items",
  "knowledge_documents",
  "knowledge_chunks",
  "ai_settings",
  "playbooks",
  "playbook_runs",
  "llm_usage",
  "usage_counters",
  "outbox_events",
  "whatsapp_templates",
] as const;
