import { z } from "zod";

/**
 * Channel-agnostic message content stored in messages.content (jsonb) and returned to the UI.
 * The ChannelFormatter (packages/channels) renders it to platform JSON; the LLM never writes platform JSON.
 */

export const Attachment = z.object({
  kind: z.enum(["image", "audio", "video", "file", "sticker"]),
  /** Rehosted asset (S3/R2) once media.rehost finishes; null while pending. */
  mediaAssetId: z.uuid().nullable(),
  /** Signed or public URL for display (short-lived). */
  url: z.string().nullable(),
  mimeType: z.string().nullable(),
  fileName: z.string().nullable(),
  sizeBytes: z.number().int().nullable(),
  durationSec: z.number().nullable(),
  /** Voice-note transcription (Bangla STT). */
  transcript: z.string().nullable().optional(),
});
export type Attachment = z.infer<typeof Attachment>;

export const QuickReply = z.object({ title: z.string().max(20), payload: z.string().max(1000) });
export type QuickReply = z.infer<typeof QuickReply>;

export const ProductCard = z.object({
  productId: z.uuid(),
  variantId: z.uuid().nullable(),
  title: z.string(),
  subtitle: z.string().nullable(),
  priceMinor: z.number().int(),
  imageUrl: z.string().nullable(),
  inStock: z.boolean(),
});
export type ProductCard = z.infer<typeof ProductCard>;

export const MessageContent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string(), quickReplies: z.array(QuickReply).optional() }),
  z.object({ type: z.literal("media"), text: z.string().nullable(), attachments: z.array(Attachment).min(1) }),
  z.object({ type: z.literal("products"), text: z.string().nullable(), products: z.array(ProductCard).min(1).max(10) }),
  z.object({
    type: z.literal("order_confirmation"),
    text: z.string(),
    orderId: z.uuid(),
    orderNumber: z.number().int(),
    totalMinor: z.number().int(),
    confirmed: z.boolean(),
  }),
  z.object({ type: z.literal("postback"), title: z.string(), payload: z.string() }),
  z.object({ type: z.literal("location"), latitude: z.number(), longitude: z.number(), label: z.string().nullable() }),
  z.object({ type: z.literal("template"), name: z.string(), language: z.string(), text: z.string().nullable() }),
  /** Internal system line in the thread ("AI handed over to a human", "Assigned to Rahim"). */
  z.object({ type: z.literal("event"), event: z.string(), params: z.record(z.string(), z.string()).optional() }),
  z.object({ type: z.literal("unsupported"), providerType: z.string(), text: z.string().nullable() }),
]);
export type MessageContent = z.infer<typeof MessageContent>;

/** AI metadata attached to AI-authored messages (shown in the inbox "why" popover and admin review). */
export const AiMessageMeta = z.object({
  model: z.string(),
  confidence: z.number().min(0).max(1).nullable(),
  toolCalls: z.array(z.object({ name: z.string(), ok: z.boolean() })),
  sources: z.array(z.object({ kind: z.enum(["knowledge_item", "knowledge_chunk", "product"]), id: z.string(), title: z.string().nullable() })),
  verifier: z.object({ passed: z.boolean(), issues: z.array(z.string()) }).nullable(),
  latencyMs: z.number().int().nullable(),
});
export type AiMessageMeta = z.infer<typeof AiMessageMeta>;
