/**
 * What the worker needs from @ecom/ai (LLMGateway, agent turn loop, embeddings, transcription).
 * `ai.binding.ts` maps it onto the package's AiEngine.
 */
import type { AiMessageMeta, MessagingChannel, ProductCard, QuickReply } from "@ecom/contracts";

export interface AgentTurnInput {
  workspaceId: string;
  conversationId: string;
  channel: MessagingChannel;
  /** Latest customer message that triggered the turn (bursts merged). */
  triggerMessageId: string;
  /** True when the AI has never written in this conversation (disclosure line is due). */
  firstAiTurn: boolean;
  signal?: AbortSignal;
}

/** Server-computed COD order draft (prices from the catalog). The worker persists it and asks for confirmation. */
export interface OrderDraft {
  items: Array<{
    productId: string;
    variantId: string;
    productName: string;
    variantTitle: string | null;
    sku: string | null;
    imageUrl: string | null;
    unitPriceMinor: number;
    quantity: number;
    lineTotalMinor: number;
  }>;
  customer: { name: string | null; phone: string | null; address: string | null; district: string | null; area: string | null };
  deliveryZone: { id: string; kind: string; name: string } | null;
  subtotalMinor: number;
  deliveryChargeMinor: number;
  discountMinor: number;
  totalMinor: number;
  note: string | null;
  missingFields: string[];
  stockIssues: Array<{ variantId: string; requested: number; available: number }>;
  requiresHumanApproval: boolean;
  readyForConfirmation: boolean;
}

export interface AgentTurnResult {
  /** "skipped": the engine declined (AI disabled, channel disabled...) — send nothing. */
  status: "reply" | "handoff" | "skipped";
  skipReason: string | null;
  /** Customer-facing reply (also set on handoff: the "a person will reply" notice). */
  reply: { text: string; quickReplies: QuickReply[]; products: ProductCard[] } | null;
  handoff: { reason: string; summary: string; suggestedReply: string | null } | null;
  orderDraft: OrderDraft | null;
  meta: AiMessageMeta;
}

export interface EmbedResult {
  embeddings: number[][];
  model: string;
}

export interface CommentSuggestion {
  publicReply: string;
  privateReply: string | null;
  intent: "price_query" | "order_intent" | "product_question" | "complaint" | "praise" | "spam" | "other" | null;
}

export interface AiPort {
  runAgentTurn(input: AgentTurnInput): Promise<AgentTurnResult>;
  embed(input: { workspaceId: string; texts: string[] }): Promise<EmbedResult>;
  transcribe(input: { workspaceId: string; audio: Buffer; mimeType: string; conversationId?: string | null; messageId?: string | null }): Promise<{ text: string; language: string | null; durationSec: number | null }>;
  /** Throws when the AI or comment replies are disabled (playbooks fall back to templates). */
  suggestCommentReply(input: { workspaceId: string; commentId: string; hidePrices: boolean }): Promise<CommentSuggestion>;
}
