import { Inject, Injectable } from "@nestjs/common";
import type { KnowledgeEmbedJob, QueueInputs } from "@ecom/contracts";
import type { Logger } from "@ecom/shared";
import { APP_LOGGER } from "../../config/config.module.js";
import { QueueService } from "../../queue/queue.module.js";

type ProductEmbedTarget = Extract<KnowledgeEmbedJob["target"], { kind: "product" | "delete_product" }>;

/** Debounce window: bursts of edits (editor save + image adds) collapse into one embed job. */
const EMBED_DEBOUNCE_MS = 5_000;

/**
 * Enqueues knowledge.embed for product text changes (name, description, category, tags, variants, prices).
 * Jobs are debounced per product with BullMQ deduplication. The worker writes products.embedding, which turns on
 * the vector branch of the AI's search_products tool.
 */
@Injectable()
export class ProductEmbedder {
  constructor(
    private readonly queues: QueueService,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {}

  async productChanged(workspaceId: string, productId: string): Promise<void> {
    await this.enqueue(workspaceId, { kind: "product", productId });
  }

  async productDeleted(workspaceId: string, productId: string): Promise<void> {
    await this.enqueue(workspaceId, { kind: "delete_product", productId });
  }

  async productsChanged(workspaceId: string, productIds: Iterable<string>): Promise<void> {
    for (const id of new Set(productIds)) await this.productChanged(workspaceId, id);
  }

  private async enqueue(workspaceId: string, target: ProductEmbedTarget): Promise<void> {
    const payload: QueueInputs["knowledge.embed"] = { workspaceId, target };
    try {
      const dedupeId = `embed-product-${target.productId}`;
      await this.queues.add("knowledge.embed", payload, {
        delay: target.kind === "product" ? EMBED_DEBOUNCE_MS : 0,
        deduplication: { id: dedupeId, ttl: EMBED_DEBOUNCE_MS, extend: true, replace: true },
      });
    } catch (err) {
      // Embedding is derived data: never fail the user's write because Redis is briefly unavailable.
      this.log.error({ err: (err as Error).message, productId: target.productId }, "failed to enqueue product embed");
    }
  }
}
