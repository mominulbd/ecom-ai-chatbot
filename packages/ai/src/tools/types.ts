import type { AiSettings, ChannelType, ProductCard } from "@ecom/contracts";
import type { Database } from "@ecom/db";
import type { Logger } from "@ecom/shared";

export interface ToolTraceEntry {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  resultSummary: string | null;
  latencyMs: number;
}

export interface RetrievalSource {
  kind: "knowledge_item" | "knowledge_chunk" | "product";
  id: string;
  title: string | null;
}

/** Server-computed order draft (prices recomputed from the DB). Shown to the customer for confirmation. */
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
  customer: {
    name: string | null;
    phone: string | null;
    address: string | null;
    district: string | null;
    area: string | null;
  };
  deliveryZone: { id: string; kind: string; name: string } | null;
  subtotalMinor: number;
  deliveryChargeMinor: number;
  discountMinor: number;
  totalMinor: number;
  paymentMethod: "cod";
  note: string | null;
  /** Fields still needed before the order can be confirmed. */
  missingFields: Array<"name" | "phone" | "address" | "district">;
  stockIssues: Array<{ variantId: string; requested: number; available: number }>;
  /** Total above guardrails.humanApprovalAboveMinor: a human must confirm. */
  requiresHumanApproval: boolean;
  /** True when nothing is missing and stock is fine: the customer can be asked to confirm. */
  readyForConfirmation: boolean;
}

/** Mutable state of one agent attempt (reset when the gateway falls back to another model). */
export class TurnState {
  trace: ToolTraceEntry[] = [];
  outputs: unknown[] = [];
  products = new Map<string, ProductCard>();
  sources: RetrievalSource[] = [];
  orderDraft: OrderDraft | null = null;
  humanRequest: { reason: string; summary: string | null } | null = null;
  retrievalCalls = 0;
  retrievalHits = 0;

  reset(): void {
    this.trace = [];
    this.outputs = [];
    this.products.clear();
    this.sources = [];
    this.orderDraft = null;
    this.humanRequest = null;
    this.retrievalCalls = 0;
    this.retrievalHits = 0;
  }

  addSource(s: RetrievalSource): void {
    if (!this.sources.some((x) => x.kind === s.kind && x.id === s.id)) this.sources.push(s);
  }
}

export interface ToolContext {
  db: Database;
  workspaceId: string;
  settings: AiSettings;
  channel: ChannelType;
  state: TurnState;
  /** Query embedding (null when embeddings are unavailable; search falls back to lexical). */
  embedQuery: (text: string) => Promise<{ embedding: number[]; embeddingModel: string } | null>;
  log?: Logger;
}
