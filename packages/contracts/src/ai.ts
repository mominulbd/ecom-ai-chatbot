import { z } from "zod";
import { Id, IsoDateTime, MessagingChannel, PageQuery, page } from "./common.js";
import { BusinessType } from "./workspaces.js";
import { ProductCard, QuickReply } from "./messages.js";

/* -------------------------------- Knowledge -------------------------------- */

export const EmbeddingStatus = z.enum(["pending", "ready", "failed"]);

export const KnowledgeItem = z.object({
  id: Id,
  question: z.string(),
  answer: z.string(),
  tags: z.array(z.string()),
  isActive: z.boolean(),
  embeddingStatus: EmbeddingStatus,
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type KnowledgeItem = z.infer<typeof KnowledgeItem>;

export const KnowledgeItemListQuery = PageQuery.extend({ q: z.string().trim().max(100).optional() });
export type KnowledgeItemListQuery = z.infer<typeof KnowledgeItemListQuery>;
export const KnowledgeItemPage = page(KnowledgeItem);
export type KnowledgeItemPage = z.infer<typeof KnowledgeItemPage>;

export const CreateKnowledgeItemBody = z.object({
  question: z.string().trim().min(2).max(500),
  answer: z.string().trim().min(1).max(4000),
  tags: z.array(z.string().trim().max(40)).max(10).default([]),
  isActive: z.boolean().default(true),
});
export type CreateKnowledgeItemBody = z.infer<typeof CreateKnowledgeItemBody>;
export const UpdateKnowledgeItemBody = CreateKnowledgeItemBody.partial();
export type UpdateKnowledgeItemBody = z.infer<typeof UpdateKnowledgeItemBody>;
export const KnowledgeItemParams = z.object({ itemId: Id });

export const KnowledgeDocumentStatus = z.enum(["uploaded", "processing", "ready", "failed"]);
export const KnowledgeDocument = z.object({
  id: Id,
  title: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  pageCount: z.number().int().nullable(),
  chunkCount: z.number().int(),
  status: KnowledgeDocumentStatus,
  error: z.string().nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type KnowledgeDocument = z.infer<typeof KnowledgeDocument>;
export const KnowledgeDocumentsResponse = z.object({ items: z.array(KnowledgeDocument) });
export type KnowledgeDocumentsResponse = z.infer<typeof KnowledgeDocumentsResponse>;

/** POST /knowledge/documents — after uploading the PDF via /media/uploads (purpose knowledge_document). */
export const CreateKnowledgeDocumentBody = z.object({
  mediaAssetId: Id,
  title: z.string().trim().min(1).max(200).optional(),
});
export type CreateKnowledgeDocumentBody = z.infer<typeof CreateKnowledgeDocumentBody>;
/** Multipart fields next to the PDF file on POST /knowledge/documents (multipart variant). */
export const CreateKnowledgeDocumentUploadFields = z.object({ title: z.string().trim().max(200).optional() });
export type CreateKnowledgeDocumentUploadFields = z.infer<typeof CreateKnowledgeDocumentUploadFields>;
export const KnowledgeDocumentParams = z.object({ documentId: Id });

/** POST /knowledge/search — debug retrieval (what the AI would see). */
export const KnowledgeSearchBody = z.object({ query: z.string().trim().min(1).max(500), limit: z.int().min(1).max(20).default(5) });
export type KnowledgeSearchBody = z.infer<typeof KnowledgeSearchBody>;
export const KnowledgeSearchResponse = z.object({
  results: z.array(
    z.object({
      kind: z.enum(["knowledge_item", "knowledge_chunk"]),
      id: Id,
      sourceTitle: z.string(),
      content: z.string(),
      score: z.number(),
    }),
  ),
});
export type KnowledgeSearchResponse = z.infer<typeof KnowledgeSearchResponse>;

/* ------------------------------- AI settings ------------------------------- */

export const Tone = z.enum(["friendly", "professional", "warm", "energetic"]);
export type Tone = z.infer<typeof Tone>;
/** Bangla second-person form: "apni" (আপনি, respectful, default) or "tumi" (তুমি, casual). */
export const Honorific = z.enum(["apni", "tumi"]);
export type Honorific = z.infer<typeof Honorific>;
/** "auto" mirrors the customer's script (Bangla / Banglish / English). */
export const ReplyLanguage = z.enum(["auto", "bn", "banglish", "en"]);
export type ReplyLanguage = z.infer<typeof ReplyLanguage>;
export const ModelTier = z.enum(["standard", "pro"]);
export type ModelTier = z.infer<typeof ModelTier>;
export const EscalationLevel = z.enum(["cautious", "balanced", "autonomous"]);
export type EscalationLevel = z.infer<typeof EscalationLevel>;

export const Guardrails = z.object({
  /** Topics the AI may discuss besides products/orders/delivery. */
  allowedTopics: z.array(z.string().max(80)).max(20).default([]),
  blockedTopics: z.array(z.string().max(80)).max(20).default([]),
  /** Never post prices in public comment replies (move to DM). */
  hidePricesInComments: z.boolean().default(true),
  /** Max discount the AI may offer, percent. 0 = never offer discounts. */
  maxDiscountPercent: z.int().min(0).max(50).default(0),
  /** Extra phrases that force a human handoff. */
  handoffKeywords: z.array(z.string().max(60)).max(30).default([]),
  /** Orders above this total require a human to confirm (poisha). null = no limit. */
  humanApprovalAboveMinor: z.int().min(0).nullable().default(null),
  escalation: EscalationLevel.default("balanced"),
});
export type Guardrails = z.infer<typeof Guardrails>;

/** PATCH shape for guardrails: no defaults, so absent keys stay absent (zod 4 fills defaults inside .partial()). */
export const GuardrailsPatch = z.object({
  allowedTopics: z.array(z.string().max(80)).max(20).optional(),
  blockedTopics: z.array(z.string().max(80)).max(20).optional(),
  hidePricesInComments: z.boolean().optional(),
  maxDiscountPercent: z.int().min(0).max(50).optional(),
  handoffKeywords: z.array(z.string().max(60)).max(30).optional(),
  humanApprovalAboveMinor: z.int().min(0).nullable().optional(),
  escalation: EscalationLevel.optional(),
});
export type GuardrailsPatch = z.infer<typeof GuardrailsPatch>;

export const AiSettings = z.object({
  enabled: z.boolean(),
  businessName: z.string(),
  businessType: BusinessType.nullable(),
  businessDescription: z.string().nullable(),
  tone: Tone,
  honorific: Honorific,
  replyLanguage: ReplyLanguage,
  customInstructions: z.string().nullable(),
  /** Shown on first contact. Can be reworded, never disabled (platform policy). */
  disclosureText: z.string(),
  guardrails: Guardrails,
  modelTier: ModelTier,
  voiceNotesEnabled: z.boolean(),
  channels: z.record(MessagingChannel, z.boolean()),
  commentsEnabled: z.boolean(),
  updatedAt: IsoDateTime,
});
export type AiSettings = z.infer<typeof AiSettings>;

/** PATCH /ai-settings */
export const UpdateAiSettingsBody = z.object({
  enabled: z.boolean().optional(),
  businessName: z.string().trim().min(1).max(80).optional(),
  businessType: BusinessType.optional(),
  businessDescription: z.string().trim().max(2000).nullable().optional(),
  tone: Tone.optional(),
  honorific: Honorific.optional(),
  replyLanguage: ReplyLanguage.optional(),
  customInstructions: z.string().trim().max(4000).nullable().optional(),
  disclosureText: z.string().trim().min(10).max(300).optional(),
  guardrails: GuardrailsPatch.optional(),
  modelTier: ModelTier.optional(),
  voiceNotesEnabled: z.boolean().optional(),
  channels: z.record(MessagingChannel, z.boolean()).optional(),
  commentsEnabled: z.boolean().optional(),
});
export type UpdateAiSettingsBody = z.infer<typeof UpdateAiSettingsBody>;

/* --------------------------------- Test Lab -------------------------------- */

/** POST /test-lab/sessions — sandbox chat as a customer. Sessions live ~24h (Redis). */
export const CreateTestSessionBody = z.object({ channel: MessagingChannel.default("messenger") });
export type CreateTestSessionBody = z.infer<typeof CreateTestSessionBody>;
export const TestSession = z.object({ id: z.string(), channel: MessagingChannel, createdAt: IsoDateTime });
export type TestSession = z.infer<typeof TestSession>;
export const TestSessionParams = z.object({ sessionId: z.string().min(8).max(64) });

export const TestToolCall = z.object({
  name: z.string(),
  args: z.record(z.string(), z.unknown()),
  ok: z.boolean(),
  resultSummary: z.string().nullable(),
  latencyMs: z.number().int(),
});
export type TestToolCall = z.infer<typeof TestToolCall>;

export const TestLabTurn = z.object({
  id: z.string(),
  role: z.enum(["customer", "ai", "system"]),
  text: z.string(),
  quickReplies: z.array(QuickReply).default([]),
  products: z.array(ProductCard).default([]),
  /** AI turn diagnostics (null for customer turns). */
  debug: z
    .object({
      model: z.string(),
      confidence: z.number().nullable(),
      needsHuman: z.boolean(),
      handoffReason: z.string().nullable(),
      toolCalls: z.array(TestToolCall),
      sources: z.array(z.object({ kind: z.string(), id: z.string(), title: z.string().nullable() })),
      verifier: z.object({ passed: z.boolean(), issues: z.array(z.string()) }),
      latencyMs: z.number().int(),
      inputTokens: z.number().int(),
      outputTokens: z.number().int(),
      detectedLanguage: z.enum(["bn", "banglish", "en", "mixed"]).nullable(),
      regenerated: z.boolean().optional(),
      escalatedToPro: z.boolean().optional(),
      register: z.enum(["bn", "banglish", "en"]).optional(),
      attempts: z.array(z.object({ model: z.string(), error: z.string() })).optional(),
    })
    .nullable(),
  createdAt: IsoDateTime,
});
export type TestLabTurn = z.infer<typeof TestLabTurn>;

/** POST /test-lab/sessions/:sessionId/messages */
export const TestLabMessageBody = z.object({
  text: z.string().trim().min(1).max(2000).optional(),
  /** Simulate a quick-reply / button postback. */
  postbackPayload: z.string().max(1000).optional(),
});
export type TestLabMessageBody = z.infer<typeof TestLabMessageBody>;
export const TestLabMessageResponse = z.object({ turns: z.array(TestLabTurn) });
export type TestLabMessageResponse = z.infer<typeof TestLabMessageResponse>;
/** GET /test-lab/sessions/:sessionId */
export const TestSessionDetail = TestSession.extend({ turns: z.array(TestLabTurn) });
export type TestSessionDetail = z.infer<typeof TestSessionDetail>;

/* --------------------------------- Playbooks ------------------------------- */

export const PlaybookKey = z.enum(["welcome", "comment_reply_dm"]);
export type PlaybookKey = z.infer<typeof PlaybookKey>;

export const WelcomePlaybookConfig = z.object({
  /** Message for a customer's first-ever message (supports {{name}}, {{business}}). */
  message: z.string().trim().min(1).max(1000),
  quickReplies: z.array(QuickReply).max(13).default([]),
  channels: z.array(MessagingChannel).default(["messenger", "instagram", "whatsapp"]),
  /** Let the AI continue answering the first message after the welcome. */
  aiContinues: z.boolean().default(true),
});
export type WelcomePlaybookConfig = z.infer<typeof WelcomePlaybookConfig>;

export const CommentReplyDmPlaybookConfig = z.object({
  /** Empty = any comment. Matching is case-insensitive and Bangla-digit tolerant. */
  triggerKeywords: z.array(z.string().max(60)).max(30).default([]),
  /** "all" posts or specific post external ids. */
  postScope: z.discriminatedUnion("type", [
    z.object({ type: z.literal("all") }),
    z.object({ type: z.literal("posts"), postIds: z.array(z.string()).min(1).max(50) }),
  ]),
  /** Public reply variations (one is picked at random to avoid spam detection). */
  publicReplies: z.array(z.string().trim().min(1).max(300)).min(1).max(10),
  /** Let the AI write the public reply instead of the variations. */
  aiPublicReply: z.boolean().default(false),
  /** Private reply (DM) text; null = no DM. */
  privateMessage: z.string().trim().max(1000).nullable(),
  aiPrivateReply: z.boolean().default(false),
  hideComment: z.boolean().default(false),
  channels: z.array(z.enum(["fb_comments", "instagram"])).default(["fb_comments", "instagram"]),
});
export type CommentReplyDmPlaybookConfig = z.infer<typeof CommentReplyDmPlaybookConfig>;

export const PlaybookStats = z.object({ runs7d: z.number().int(), lastRunAt: IsoDateTime.nullable() });

export const Playbook = z.discriminatedUnion("key", [
  z.object({ key: z.literal("welcome"), enabled: z.boolean(), config: WelcomePlaybookConfig, stats: PlaybookStats, updatedAt: IsoDateTime }),
  z.object({
    key: z.literal("comment_reply_dm"),
    enabled: z.boolean(),
    config: CommentReplyDmPlaybookConfig,
    stats: PlaybookStats,
    updatedAt: IsoDateTime,
  }),
]);
export type Playbook = z.infer<typeof Playbook>;
export const PlaybooksResponse = z.object({ items: z.array(Playbook) });
export type PlaybooksResponse = z.infer<typeof PlaybooksResponse>;
export const PlaybookParams = z.object({ key: PlaybookKey });

/** PATCH /playbooks/:key — config is validated against the key's schema server-side. */
export const UpdatePlaybookBody = z.object({
  enabled: z.boolean().optional(),
  config: z.union([WelcomePlaybookConfig, CommentReplyDmPlaybookConfig]).optional(),
});
export type UpdatePlaybookBody = z.infer<typeof UpdatePlaybookBody>;

export const PLAYBOOK_CONFIG_SCHEMAS = {
  welcome: WelcomePlaybookConfig,
  comment_reply_dm: CommentReplyDmPlaybookConfig,
} as const;
