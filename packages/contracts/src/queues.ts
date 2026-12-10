import { z } from "zod";
import { ChannelType, Id, IsoDate, IsoDateTime } from "./common.js";
import { WebhookProvider } from "./admin.js";
import { PlaybookKey } from "./ai.js";

/**
 * BullMQ queues. Names use dots (BullMQ forbids ":" in queue names).
 * Rule: every job payload carries `workspaceId` (workers set the tenant context from it),
 * except `inbound.event` (the tenant is unknown until the payload is normalized) and `usage.rollup`.
 */
export const QUEUES = {
  inboundEvent: "inbound.event",
  outboundSend: "outbound.send",
  aiReply: "ai.reply",
  mediaRehost: "media.rehost",
  playbookRun: "playbook.run",
  knowledgeEmbed: "knowledge.embed",
  usageRollup: "usage.rollup",
} as const;
export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];
export const QUEUE_NAMES = Object.values(QUEUES) as QueueName[];

/** ingest -> worker: one raw webhook_events row to normalize and process. */
export const InboundEventJob = z.object({
  webhookEventId: Id,
  provider: WebhookProvider,
  receivedAt: IsoDateTime,
  /** Set when an admin replays a failed event. */
  replay: z.boolean().default(false),
});
export type InboundEventJob = z.infer<typeof InboundEventJob>;

/** Send one already-persisted outbound message (messages row, delivery_status=queued). */
/**
 * "whatsapp_template": an approved WhatsApp template (messages.content.type = "template"). Allowed outside the 24 h
 * customer service window; the worker builds the Graph `template` payload from the stored parameters.
 */
export const OutboundSendKind = z.enum(["dm", "whatsapp_template", "comment_public_reply", "comment_private_reply", "comment_hide"]);
export type OutboundSendKind = z.infer<typeof OutboundSendKind>;
export const OutboundSendJob = z.object({
  workspaceId: Id,
  /**
   * The messages row to send (kind "dm"). Null for comment kinds: a public comment reply has no messages row
   * (messages.conversation_id is NOT NULL); its state lives on the comments row, keyed by `commentId`.
   */
  messageId: Id.nullable(),
  conversationId: Id.nullable(),
  channelConnectionId: Id,
  /** Lower = sooner. Lanes: agent 1, ai 2, playbook 3. */
  priority: z.int().min(1).max(10),
  kind: OutboundSendKind,
  /** For comment kinds. */
  commentId: Id.optional(),
  /** For "comment_hide": true = hide, false = unhide. */
  hidden: z.boolean().optional(),
});
export type OutboundSendJob = z.infer<typeof OutboundSendJob>;

/** Generate an AI reply for a conversation. Debounced: jobId = `ai:${conversationId}` with delay. */
export const AiReplyJob = z.object({
  workspaceId: Id,
  conversationId: Id,
  /** Latest inbound message id that triggered the turn (bursts are merged). */
  triggerMessageId: Id,
  reason: z.enum(["inbound", "giveback", "postback", "comment"]),
});
export type AiReplyJob = z.infer<typeof AiReplyJob>;

/** Download Meta CDN media (expiring URLs) to S3/R2. */
export const MediaRehostJob = z.object({
  workspaceId: Id,
  mediaAssetId: Id,
  sourceUrl: z.url(),
  messageId: Id.optional(),
  /** Transcribe voice notes after rehosting. */
  transcribe: z.boolean().default(false),
});
export type MediaRehostJob = z.infer<typeof MediaRehostJob>;

export const PlaybookRunJob = z.object({
  workspaceId: Id,
  playbookKey: PlaybookKey,
  trigger: z.discriminatedUnion("type", [
    z.object({ type: z.literal("first_contact"), conversationId: Id, messageId: Id }),
    z.object({ type: z.literal("comment"), commentId: Id }),
  ]),
  /** Unique per trigger (also stored in playbook_runs.dedupe_key). */
  dedupeKey: z.string(),
});
export type PlaybookRunJob = z.infer<typeof PlaybookRunJob>;

export const KnowledgeEmbedJob = z.object({
  workspaceId: Id,
  target: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("item"), itemId: Id }),
    z.object({ kind: z.literal("document"), documentId: Id }),
    z.object({ kind: z.literal("delete_item"), itemId: Id }),
    z.object({ kind: z.literal("delete_document"), documentId: Id }),
    /** Embed catalog text (name, category, tags, description, variants) into products.embedding. */
    z.object({ kind: z.literal("product"), productId: Id }),
    z.object({ kind: z.literal("delete_product"), productId: Id }),
  ]),
});
export type KnowledgeEmbedJob = z.infer<typeof KnowledgeEmbedJob>;

/** Scheduled (repeatable) job: roll llm_usage + messages into usage_counters for a day. */
export const UsageRollupJob = z.object({
  date: IsoDate.optional(),
  workspaceId: Id.optional(),
});
export type UsageRollupJob = z.infer<typeof UsageRollupJob>;

export const QUEUE_SCHEMAS = {
  [QUEUES.inboundEvent]: InboundEventJob,
  [QUEUES.outboundSend]: OutboundSendJob,
  [QUEUES.aiReply]: AiReplyJob,
  [QUEUES.mediaRehost]: MediaRehostJob,
  [QUEUES.playbookRun]: PlaybookRunJob,
  [QUEUES.knowledgeEmbed]: KnowledgeEmbedJob,
  [QUEUES.usageRollup]: UsageRollupJob,
} as const;

export type QueuePayloads = {
  [K in QueueName]: z.infer<(typeof QUEUE_SCHEMAS)[K]>;
};
export type QueueInputs = {
  [K in QueueName]: z.input<(typeof QUEUE_SCHEMAS)[K]>;
};

/**
 * outbox_events rows with topic "queue": the relay adds `job` to the queue named by `destination`.
 * The relay also accepts a bare job payload (no `job` wrapper) for older rows.
 */
export const OutboxQueuePayload = z.object({
  job: z.unknown(),
  opts: z
    .object({
      jobId: z.string().optional(),
      delay: z.number().int().min(0).optional(),
      priority: z.number().int().min(1).optional(),
      deduplication: z
        .object({
          id: z.string(),
          ttl: z.number().int().optional(),
          extend: z.boolean().optional(),
          replace: z.boolean().optional(),
          keepLastIfActive: z.boolean().optional(),
        })
        .optional(),
    })
    .optional(),
});
export type OutboxQueuePayload = z.infer<typeof OutboxQueuePayload>;

/**
 * BullMQ custom job ids must not contain ":" (unless they split into exactly 3 parts), so ids use "-".
 * Shared by the API and the worker so the same logical job gets the same id everywhere.
 */
export const JOB_IDS = {
  inbound: (webhookEventId: string) => `in-${webhookEventId}`,
  send: (messageId: string) => `send-${messageId}`,
} as const;

/**
 * ai.reply debounce: one pending reply per conversation; later bursts replace the pending job and extend
 * the delay. Do NOT use a fixed jobId (finished jobs are kept for an hour and would block later turns).
 */
export function aiReplyJobOptions(conversationId: string, delayMs = 3_000) {
  return {
    delay: delayMs,
    deduplication: { id: `ai-${conversationId}`, ttl: Math.max(delayMs, 1), extend: true, replace: true, keepLastIfActive: true },
  };
}

/** Default job options per queue (attempts/backoff). Workers and producers share these. */
export const QUEUE_DEFAULTS: Record<QueueName, { attempts: number; backoffMs: number; removeOnCompleteAge: number; removeOnFailAge: number }> = {
  "inbound.event": { attempts: 10, backoffMs: 1_000, removeOnCompleteAge: 3_600, removeOnFailAge: 14 * 86_400 },
  "outbound.send": { attempts: 5, backoffMs: 2_000, removeOnCompleteAge: 3_600, removeOnFailAge: 14 * 86_400 },
  "ai.reply": { attempts: 3, backoffMs: 3_000, removeOnCompleteAge: 3_600, removeOnFailAge: 7 * 86_400 },
  "media.rehost": { attempts: 5, backoffMs: 5_000, removeOnCompleteAge: 3_600, removeOnFailAge: 7 * 86_400 },
  "playbook.run": { attempts: 3, backoffMs: 3_000, removeOnCompleteAge: 3_600, removeOnFailAge: 7 * 86_400 },
  "knowledge.embed": { attempts: 5, backoffMs: 10_000, removeOnCompleteAge: 3_600, removeOnFailAge: 7 * 86_400 },
  "usage.rollup": { attempts: 3, backoffMs: 60_000, removeOnCompleteAge: 86_400, removeOnFailAge: 7 * 86_400 },
};

/** Worker roles (WORKER_ROLES env, comma separated). "scheduler" registers repeatable jobs. */
export const WorkerRole = z.enum(["inbound", "outbound", "ai", "media", "playbooks", "knowledge", "usage", "outbox", "scheduler"]);
export type WorkerRole = z.infer<typeof WorkerRole>;

export const WORKER_ROLE_QUEUES: Record<WorkerRole, QueueName[]> = {
  inbound: ["inbound.event"],
  outbound: ["outbound.send"],
  ai: ["ai.reply"],
  media: ["media.rehost"],
  playbooks: ["playbook.run"],
  knowledge: ["knowledge.embed"],
  usage: ["usage.rollup"],
  outbox: [],
  scheduler: [],
};

/** Channel type helper for job routing. */
export const JobChannel = ChannelType;
