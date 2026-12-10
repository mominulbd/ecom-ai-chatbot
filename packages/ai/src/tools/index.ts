import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { withWorkspace, type Tx } from "@ecom/db";
import { quoteDelivery, resolveDistrict } from "./delivery.js";
import { searchKnowledge } from "./knowledge.js";
import { buildOrderDraft } from "./order.js";
import { compactProduct, loadProducts, searchProducts, toProductCard, type ProductInfo } from "./products.js";
import type { ToolContext } from "./types.js";

export * from "./types.js";
export { searchKnowledge, type KnowledgeHit } from "./knowledge.js";
export { searchProducts, loadProducts, compactProduct, toProductCard, rrf, type ProductInfo, type VariantInfo, type ProductSearchParams } from "./products.js";
export { resolveDistrict, quoteDelivery, type DeliveryQuote } from "./delivery.js";
export { buildOrderDraft, type DraftOrderInput, type DraftOrderResult } from "./order.js";

export type AgentToolName = "search_products" | "get_product" | "check_stock" | "get_delivery_charge" | "search_knowledge" | "draft_order" | "request_human";

/**
 * Model-facing view: money fields `*Minor` (poisha) become `*Taka` (BDT) so the model never has to divide by 100.
 * The verifier still checks against the raw (poisha) outputs kept in TurnState.
 */
export function forModel(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(forModel);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.endsWith("Minor") && typeof v === "number") out[`${k.slice(0, -5)}Taka`] = v / 100;
      else out[k] = forModel(v);
    }
    return out;
  }
  return value;
}

const takaToMinor = (t: number | undefined | null) => (t === undefined || t === null ? null : Math.round(t * 100));

function summarize(name: string, result: unknown): string {
  const r = result as Record<string, unknown> | null;
  if (!r) return "null";
  if ("error" in r && r["error"]) return `error: ${String(r["error"])}`;
  switch (name) {
    case "search_products":
    case "search_knowledge": {
      const list = (r["products"] ?? r["results"]) as unknown[] | undefined;
      return `${list?.length ?? 0} result(s)`;
    }
    case "get_product":
    case "check_stock": {
      const p = r["product"] as { name?: string } | undefined;
      return p?.name ? `found: ${p.name}` : "found";
    }
    case "get_delivery_charge": {
      const q = r["quote"] as { zone?: { name?: string } } | null;
      return q?.zone?.name ? `zone: ${q.zone.name}` : "district unknown; returned options";
    }
    case "draft_order": {
      const d = r["draft"] as { items?: unknown[]; readyForConfirmation?: boolean } | undefined;
      return d ? `${d.items?.length ?? 0} item(s), ready=${d.readyForConfirmation}` : "draft";
    }
    default:
      return "ok";
  }
}

/** The agent's tools. tenant id always comes from the server context, never from model arguments. */
export function buildAgentTools(ctx: ToolContext, opts: { allowOrders: boolean }): ToolSet {
  const { state } = ctx;

  const run = <I extends Record<string, unknown>>(name: AgentToolName, fn: (tx: Tx, input: I) => Promise<Record<string, unknown>>) => {
    return async (input: I): Promise<unknown> => {
      const started = performance.now();
      try {
        const result = await withWorkspace(ctx.db, ctx.workspaceId, (tx) => fn(tx, input));
        const ok = !("error" in result && result["error"]);
        state.outputs.push(result);
        state.trace.push({ name, args: input, ok, resultSummary: summarize(name, result), latencyMs: Math.round(performance.now() - started) });
        return forModel(result);
      } catch (err) {
        ctx.log?.warn({ tool: name, err: (err as Error).message }, "agent tool failed");
        state.trace.push({ name, args: input, ok: false, resultSummary: `error: ${(err as Error).message.slice(0, 200)}`, latencyMs: Math.round(performance.now() - started) });
        return { error: "tool_failed", message: "This lookup failed. Do not guess; offer to have a team member follow up." };
      }
    };
  };

  const rememberProducts = (list: ProductInfo[]) => {
    for (const p of list) {
      state.products.set(p.productId, toProductCard(p));
      state.addSource({ kind: "product", id: p.productId, title: p.name });
    }
  };

  const tools: ToolSet = {
    search_products: tool({
      description:
        "Search the shop's catalog. Use for any question about products, prices, sizes, colours or availability. " +
        "Customers often write Banglish: pass the query as written AND alternate spellings in Bangla script / English in alternate_queries " +
        "(e.g. query 'lal shari', alternate_queries ['লাল শাড়ি', 'red saree']). Prices in results are in taka.",
      inputSchema: z.object({
        query: z.string().max(200).describe("What the customer is looking for. Empty string lists recent products."),
        alternate_queries: z.array(z.string().max(200)).max(3).optional(),
        category: z.string().max(80).optional(),
        min_price_taka: z.number().min(0).optional(),
        max_price_taka: z.number().min(0).optional(),
        in_stock_only: z.boolean().optional().describe("Default true."),
        limit: z.int().min(1).max(10).optional(),
      }),
      execute: run("search_products", async (tx, i: Record<string, unknown>) => {
        state.retrievalCalls++;
        const query = String(i["query"] ?? "");
        const embedding = query.trim() ? await ctx.embedQuery(query) : null;
        const list = await searchProducts(
          tx,
          ctx.workspaceId,
          {
            query,
            alternateQueries: (i["alternate_queries"] as string[] | undefined) ?? [],
            category: (i["category"] as string | undefined) ?? null,
            minPriceMinor: takaToMinor(i["min_price_taka"] as number | undefined),
            maxPriceMinor: takaToMinor(i["max_price_taka"] as number | undefined),
            inStockOnly: (i["in_stock_only"] as boolean | undefined) ?? true,
            limit: (i["limit"] as number | undefined) ?? 5,
          },
          embedding,
        );
        if (list.length) state.retrievalHits++;
        rememberProducts(list);
        return { products: list.map((p) => compactProduct(p)) };
      }),
    }),

    get_product: tool({
      description: "Full details of one product (description, all variants with price and stock, images). Use the productId from search_products.",
      inputSchema: z.object({ product_id: z.uuid() }),
      execute: run("get_product", async (tx, i: Record<string, unknown>) => {
        const [p] = await loadProducts(tx, ctx.workspaceId, [String(i["product_id"])]);
        if (!p) return { error: "product_not_found" };
        rememberProducts([p]);
        return { product: { ...compactProduct(p, 30), description: p.description, tags: p.tags, images: p.images } };
      }),
    }),

    check_stock: tool({
      description: "Current stock for a product (optionally one variant). Always call this before telling a customer something is available in a specific size/colour.",
      inputSchema: z.object({ product_id: z.uuid(), variant_id: z.uuid().optional() }),
      execute: run("check_stock", async (tx, i: Record<string, unknown>) => {
        const [p] = await loadProducts(tx, ctx.workspaceId, [String(i["product_id"])]);
        if (!p) return { error: "product_not_found" };
        rememberProducts([p]);
        const variants = i["variant_id"] ? p.variants.filter((v) => v.variantId === i["variant_id"]) : p.variants;
        if (!variants.length) return { error: "variant_not_found" };
        return {
          product: { productId: p.productId, name: p.name },
          variants: variants.map((v) => ({ variantId: v.variantId, title: v.title, options: v.options, priceMinor: v.priceMinor, stockQty: v.stockQty, inStock: v.inStock })),
          note: "stockQty null means the seller does not track stock for that variant (it can be ordered).",
        };
      }),
    }),

    get_delivery_charge: tool({
      description: "Delivery charge and time for a location (district or Dhaka area, any script). If the location is unknown, returns the inside/outside Dhaka options.",
      inputSchema: z.object({ location: z.string().max(200) }),
      execute: run("get_delivery_charge", async (tx, i: Record<string, unknown>) => {
        const district = resolveDistrict(String(i["location"] ?? ""));
        const { quote, options } = await quoteDelivery(tx, ctx.workspaceId, district);
        return { quote, options, paymentMethod: "Cash on delivery" };
      }),
    }),

    search_knowledge: tool({
      description:
        "Search the shop's knowledge base (FAQ, policies: return/exchange, payment, shop address, timings, size guides). " +
        "Use for any non-product question. Answer only from the returned content.",
      inputSchema: z.object({ query: z.string().min(1).max(300), limit: z.int().min(1).max(8).optional() }),
      execute: run("search_knowledge", async (tx, i: Record<string, unknown>) => {
        state.retrievalCalls++;
        const query = String(i["query"]);
        const results = await searchKnowledge(tx, ctx.workspaceId, query, (i["limit"] as number | undefined) ?? 4, await ctx.embedQuery(query));
        if (results.length) state.retrievalHits++;
        for (const r of results) state.addSource({ kind: r.kind, id: r.id, title: r.sourceTitle });
        return { results: results.map((r) => ({ source: r.sourceTitle, content: r.content })) };
      }),
    }),

    request_human: tool({
      description:
        "Hand the conversation to a human team member. Use when the customer asks for a person, is upset, wants a refund/complaint handled, " +
        "or you cannot answer from the tools. Then tell the customer a team member will reply.",
      inputSchema: z.object({ reason: z.string().max(200), summary: z.string().max(600).optional() }),
      execute: run("request_human", async (_tx, i: Record<string, unknown>) => {
        state.humanRequest = { reason: String(i["reason"]), summary: (i["summary"] as string | undefined) ?? null };
        return { ok: true, instruction: "A human has been notified. Tell the customer briefly that a team member will reply soon." };
      }),
    }),
  };

  if (opts.allowOrders) {
    tools["draft_order"] = tool({
      description:
        "Prepare a Cash-on-Delivery order draft once the customer wants to buy. Pass variant ids from search/get_product and whatever customer " +
        "details you have (name, phone, full address, district). The server recomputes prices. The order is NOT placed: show the summary " +
        "(items, delivery charge, total) and ask the customer to confirm with the Confirm button. Ask for any missingFields first.",
      inputSchema: z.object({
        items: z
          .array(z.object({ variant_id: z.uuid().optional(), product_id: z.uuid().optional(), quantity: z.int().min(1).max(99) }))
          .min(1)
          .max(20),
        customer: z.object({
          name: z.string().max(120).optional(),
          phone: z.string().max(30).optional(),
          address: z.string().max(500).optional(),
          district: z.string().max(80).optional(),
          area: z.string().max(120).optional(),
        }),
        note: z.string().max(500).optional(),
      }),
      execute: run("draft_order", async (tx, i: Record<string, unknown>) => {
        const items = (i["items"] as Array<{ variant_id?: string; product_id?: string; quantity: number }>).map((x) => ({
          variantId: x.variant_id,
          productId: x.product_id,
          quantity: x.quantity,
        }));
        const result = await buildOrderDraft(tx, ctx.workspaceId, { items, customer: (i["customer"] as Record<string, string | undefined>) ?? {}, note: i["note"] as string | undefined }, ctx.settings.guardrails);
        if (!result.ok) return { error: result.error, details: result.details ?? null };
        state.orderDraft = result.draft;
        return {
          draft: result.draft,
          instruction: result.draft.readyForConfirmation
            ? "Show this summary and ask the customer to press Confirm. Do not say the order is placed."
            : "Ask the customer for the missing details (or adjust quantities for stock issues) before confirming.",
        };
      }),
    });
  }

  return tools;
}
