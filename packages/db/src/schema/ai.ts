import { sql } from "drizzle-orm";
import { bigint, boolean, date, index, integer, jsonb, pgTable, primaryKey, text, uniqueIndex, uuid, vector } from "drizzle-orm/pg-core";
import type { Guardrails } from "@ecom/contracts";
import { createdAt, pk, timestamps, tsz } from "./_helpers.js";
import {
  embeddingStatus,
  honorific,
  knowledgeDocStatus,
  knowledgeSourceType,
  modelTier,
  playbookKey,
  replyLanguage,
  tone,
} from "./enums.js";
import { users } from "./auth.js";
import { workspaces } from "./tenancy.js";
import { mediaAssets } from "./commerce.js";
import { comments, conversations } from "./inbox.js";

export { EMBEDDING_DIMENSIONS } from "./_helpers.js";
import { EMBEDDING_DIMENSIONS } from "./_helpers.js";

/* --------------------------------- Knowledge -------------------------------- */

export const knowledgeItems = pgTable(
  "knowledge_items",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    isActive: boolean("is_active").notNull().default(true),
    embeddingStatus: embeddingStatus("embedding_status").notNull().default("pending"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [index("kitems_ws_idx").on(t.workspaceId, t.updatedAt.desc()), index("kitems_question_trgm_idx").using("gin", t.question.op("gin_trgm_ops"))],
);

export const knowledgeDocuments = pgTable(
  "knowledge_documents",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    mediaAssetId: uuid("media_asset_id").references(() => mediaAssets.id, { onDelete: "set null" }),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull().default(0),
    pageCount: integer("page_count"),
    chunkCount: integer("chunk_count").notNull().default(0),
    status: knowledgeDocStatus("status").notNull().default("uploaded"),
    error: text("error"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [index("kdocs_ws_idx").on(t.workspaceId, t.createdAt.desc())],
);

/** RAG chunks for both Q&A items (1 chunk per item) and PDF documents. */
export const knowledgeChunks = pgTable(
  "knowledge_chunks",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    sourceType: knowledgeSourceType("source_type").notNull(),
    itemId: uuid("item_id").references(() => knowledgeItems.id, { onDelete: "cascade" }),
    documentId: uuid("document_id").references(() => knowledgeDocuments.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull().default(0),
    content: text("content").notNull(),
    tokenCount: integer("token_count"),
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),
    embeddingModel: text("embedding_model"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [
    index("kchunks_ws_idx").on(t.workspaceId),
    index("kchunks_item_idx").on(t.itemId),
    index("kchunks_doc_idx").on(t.documentId, t.chunkIndex),
    index("kchunks_embedding_hnsw").using("hnsw", t.embedding.op("vector_cosine_ops")),
    index("kchunks_content_trgm_idx").using("gin", t.content.op("gin_trgm_ops")),
  ],
);

/* -------------------------------- AI settings ------------------------------- */

/** One row per workspace (created with the workspace). Persona + guardrails. */
export const aiSettings = pgTable("ai_settings", {
  workspaceId: uuid("workspace_id")
    .primaryKey()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").notNull().default(true),
  businessName: text("business_name").notNull(),
  businessType: text("business_type"),
  businessDescription: text("business_description"),
  tone: tone("tone").notNull().default("friendly"),
  honorific: honorific("honorific").notNull().default("apni"),
  replyLanguage: replyLanguage("reply_language").notNull().default("auto"),
  customInstructions: text("custom_instructions"),
  disclosureText: text("disclosure_text").notNull(),
  guardrails: jsonb("guardrails").$type<Guardrails>().notNull(),
  modelTier: modelTier("model_tier").notNull().default("standard"),
  voiceNotesEnabled: boolean("voice_notes_enabled").notNull().default(true),
  /** { messenger: true, instagram: true, whatsapp: true } */
  channels: jsonb("channels").$type<Record<string, boolean>>().notNull().default({ messenger: true, instagram: true, whatsapp: true }),
  commentsEnabled: boolean("comments_enabled").notNull().default(true),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  ...timestamps(),
});

/* --------------------------------- Playbooks -------------------------------- */

export const playbooks = pgTable(
  "playbooks",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    key: playbookKey("key").notNull(),
    enabled: boolean("enabled").notNull().default(false),
    /** Validated with PLAYBOOK_CONFIG_SCHEMAS[key] from @ecom/contracts. */
    config: jsonb("config").$type<Record<string, unknown>>().notNull(),
    ...timestamps(),
  },
  (t) => [uniqueIndex("playbooks_ws_key_uq").on(t.workspaceId, t.key)],
);

/** Dedupe + stats for playbook executions (welcome once per contact identity; one run per comment). */
export const playbookRuns = pgTable(
  "playbook_runs",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    playbookKey: playbookKey("playbook_key").notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    status: text("status").notNull().default("pending"),
    conversationId: uuid("conversation_id").references(() => conversations.id, { onDelete: "set null" }),
    commentId: uuid("comment_id").references(() => comments.id, { onDelete: "set null" }),
    error: text("error"),
    createdAt: createdAt(),
    finishedAt: tsz("finished_at"),
  },
  (t) => [uniqueIndex("playbook_runs_dedupe_uq").on(t.workspaceId, t.dedupeKey), index("playbook_runs_ws_idx").on(t.workspaceId, t.playbookKey, t.createdAt.desc())],
);

/* ------------------------------ Usage / costs ------------------------------- */

/** One row per LLM / embedding / STT call. Cost in micro-USD (1 USD = 1,000,000). */
export const llmUsage = pgTable(
  "llm_usage",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id"),
    messageId: uuid("message_id"),
    /** reply | classify | summarize | embed | transcribe | verify | test_lab | comment */
    purpose: text("purpose").notNull(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    cachedInputTokens: integer("cached_input_tokens").notNull().default(0),
    audioSeconds: integer("audio_seconds").notNull().default(0),
    costUsdMicros: bigint("cost_usd_micros", { mode: "number" }).notNull().default(0),
    latencyMs: integer("latency_ms"),
    success: boolean("success").notNull().default(true),
    error: text("error"),
    /** Counts as a customer-facing "AI reply" (metering unit). */
    isReply: boolean("is_reply").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("llm_usage_ws_created_idx").on(t.workspaceId, t.createdAt.desc()), index("llm_usage_created_brin").using("brin", t.createdAt)],
);

/** Versioned model price table (per 1M tokens, micro-USD). Platform table. */
export const modelPrices = pgTable(
  "model_prices",
  {
    id: pk(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    inputPerMTokUsdMicros: bigint("input_per_mtok_usd_micros", { mode: "number" }).notNull(),
    outputPerMTokUsdMicros: bigint("output_per_mtok_usd_micros", { mode: "number" }).notNull(),
    cachedInputPerMTokUsdMicros: bigint("cached_input_per_mtok_usd_micros", { mode: "number" }),
    perAudioMinuteUsdMicros: bigint("per_audio_minute_usd_micros", { mode: "number" }),
    effectiveFrom: tsz("effective_from").notNull().defaultNow(),
    effectiveTo: tsz("effective_to"),
    ...timestamps(),
  },
  (t) => [index("model_prices_lookup_idx").on(t.provider, t.model, t.effectiveFrom.desc())],
);

/**
 * Daily counters per workspace (Asia/Dhaka day). Metrics: ai_replies, messages_in, messages_out, llm_cost_usd_micros.
 * Incremented live with INSERT ... ON CONFLICT DO UPDATE SET value = value + excluded.value; usage.rollup reconciles.
 */
export const usageCounters = pgTable(
  "usage_counters",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    metric: text("metric").notNull(),
    value: bigint("value", { mode: "number" }).notNull().default(0),
    updatedAt: tsz("updated_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.day, t.metric] }), index("usage_day_idx").on(t.day)],
);
