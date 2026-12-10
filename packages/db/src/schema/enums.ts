import { pgEnum } from "drizzle-orm/pg-core";

/** Values mirror the zod enums in @ecom/contracts (common.ts). Keep them in sync. */
export const memberRole = pgEnum("member_role", ["owner", "admin", "agent"]);
export const platformRole = pgEnum("platform_role", ["super_admin", "support", "engineer", "content_manager"]);
export const workspaceStatus = pgEnum("workspace_status", ["active", "suspended"]);
export const availability = pgEnum("availability", ["online", "away", "offline"]);
export const actorType = pgEnum("actor_type", ["user", "platform_admin", "ai", "system"]);
export const impersonationMode = pgEnum("impersonation_mode", ["read_only", "write"]);

export const channelType = pgEnum("channel_type", ["messenger", "instagram", "whatsapp", "fb_comments"]);
export const channelStatus = pgEnum("channel_status", ["active", "needs_reauth", "error", "disconnected"]);
export const webhookProvider = pgEnum("webhook_provider", ["meta_page", "meta_instagram", "meta_whatsapp"]);
export const waTemplateCategory = pgEnum("wa_template_category", ["MARKETING", "UTILITY", "AUTHENTICATION"]);
/** Mirrors WaTemplateStatus in @ecom/contracts (whatsapp-templates.ts). */
export const waTemplateStatus = pgEnum("wa_template_status", [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "PAUSED",
  "DISABLED",
  "FLAGGED",
  "IN_APPEAL",
  "PENDING_DELETION",
  "DELETED",
  "ARCHIVED",
  "LIMIT_EXCEEDED",
]);
export const webhookStatus = pgEnum("webhook_status", ["received", "processing", "processed", "failed", "ignored"]);

export const conversationStatus = pgEnum("conversation_status", ["open", "pending", "closed"]);
export const aiMode = pgEnum("ai_mode", ["ai", "human"]);
export const messageDirection = pgEnum("message_direction", ["inbound", "outbound"]);
export const senderType = pgEnum("sender_type", ["customer", "ai", "agent", "system"]);
export const deliveryStatus = pgEnum("delivery_status", ["pending", "queued", "sent", "delivered", "read", "failed", "unknown"]);
export const replyActor = pgEnum("reply_actor", ["ai", "agent"]);

export const productStatus = pgEnum("product_status", ["active", "draft", "archived"]);
export const mediaKind = pgEnum("media_kind", ["image", "audio", "video", "file"]);
export const mediaStatus = pgEnum("media_status", ["pending", "ready", "failed"]);

export const orderStatus = pgEnum("order_status", ["draft", "confirmed", "packed", "shipped", "delivered", "cancelled", "returned"]);
export const orderSource = pgEnum("order_source", ["messenger", "instagram", "whatsapp", "comment", "manual"]);
export const paymentMethod = pgEnum("payment_method", ["cod"]);
export const paymentStatus = pgEnum("payment_status", ["unpaid", "paid", "refunded"]);
export const deliveryZoneKind = pgEnum("delivery_zone_kind", ["inside_dhaka", "outside_dhaka", "district"]);

export const embeddingStatus = pgEnum("embedding_status", ["pending", "ready", "failed"]);
export const knowledgeDocStatus = pgEnum("knowledge_doc_status", ["uploaded", "processing", "ready", "failed"]);
export const knowledgeSourceType = pgEnum("knowledge_source_type", ["item", "document"]);
export const playbookKey = pgEnum("playbook_key", ["welcome", "comment_reply_dm"]);
export const tone = pgEnum("ai_tone", ["friendly", "professional", "warm", "energetic"]);
export const honorific = pgEnum("honorific", ["apni", "tumi"]);
export const replyLanguage = pgEnum("reply_language", ["auto", "bn", "banglish", "en"]);
export const modelTier = pgEnum("model_tier", ["standard", "pro"]);

export const tutorialStatus = pgEnum("tutorial_status", ["draft", "published", "archived"]);
export const videoProvider = pgEnum("video_provider", ["youtube", "bunny", "url"]);
export const dataDeletionSource = pgEnum("data_deletion_source", ["meta_callback", "meta_deauthorize", "tenant_request"]);
export const dataDeletionStatus = pgEnum("data_deletion_status", ["received", "processing", "completed", "failed"]);
