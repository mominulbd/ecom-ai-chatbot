import { BdPhone, type Guardrails } from "@ecom/contracts";
import { and, eq, inArray, isNull, products, productVariants, type Tx } from "@ecom/db";
import { quoteDelivery, resolveDistrict } from "./delivery.js";
import { loadProducts } from "./products.js";
import type { OrderDraft } from "./types.js";

export interface DraftOrderInput {
  items: Array<{ variantId?: string | undefined; productId?: string | undefined; quantity: number }>;
  customer: {
    name?: string | undefined;
    phone?: string | undefined;
    address?: string | undefined;
    district?: string | undefined;
    area?: string | undefined;
  };
  note?: string | undefined;
}

export type DraftOrderResult =
  | { ok: true; draft: OrderDraft }
  | { ok: false; error: string; details?: unknown };

/**
 * Builds an order draft with prices recomputed from the catalog. Nothing is written here: the worker persists the
 * draft and sends a confirmation card; only the customer's Confirm postback finalizes the order (research/09 §4.2).
 */
export async function buildOrderDraft(tx: Tx, workspaceId: string, input: DraftOrderInput, guardrails: Guardrails): Promise<DraftOrderResult> {
  if (!input.items.length) return { ok: false, error: "no_items" };

  const variantIds = input.items.map((i) => i.variantId).filter((v): v is string => !!v);
  const productOnly = input.items.filter((i) => !i.variantId && i.productId).map((i) => i.productId!);

  // Resolve product-only items to their single variant; ask for a choice otherwise.
  const resolved = new Map<string, string>();
  if (productOnly.length) {
    const vs = await tx
      .select({ id: productVariants.id, productId: productVariants.productId, title: productVariants.title })
      .from(productVariants)
      .where(and(eq(productVariants.workspaceId, workspaceId), inArray(productVariants.productId, productOnly), isNull(productVariants.deletedAt)));
    for (const pid of productOnly) {
      const list = vs.filter((v) => v.productId === pid);
      if (list.length === 1) resolved.set(pid, list[0]!.id);
      else if (list.length > 1) return { ok: false, error: "variant_required", details: { productId: pid, variants: list.map((v) => ({ variantId: v.id, title: v.title })) } };
      else return { ok: false, error: "product_not_found", details: { productId: pid } };
    }
  }

  const allVariantIds = [...new Set([...variantIds, ...resolved.values()])];
  const vrows = await tx
    .select({ id: productVariants.id, productId: productVariants.productId })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(
      and(
        eq(productVariants.workspaceId, workspaceId),
        inArray(productVariants.id, allVariantIds),
        isNull(productVariants.deletedAt),
        isNull(products.deletedAt),
        eq(products.status, "active"),
      ),
    );
  const missing = allVariantIds.filter((id) => !vrows.some((v) => v.id === id));
  if (missing.length) return { ok: false, error: "variant_not_found", details: { variantIds: missing } };

  const infos = await loadProducts(tx, workspaceId, [...new Set(vrows.map((v) => v.productId))]);
  const variantInfo = new Map(infos.flatMap((p) => p.variants.map((v) => [v.variantId, { p, v }] as const)));

  const merged = new Map<string, number>();
  for (const it of input.items) {
    const vid = it.variantId ?? (it.productId ? resolved.get(it.productId) : undefined);
    if (!vid) continue;
    merged.set(vid, (merged.get(vid) ?? 0) + Math.max(1, Math.min(999, Math.trunc(it.quantity))));
  }

  const items: OrderDraft["items"] = [];
  const stockIssues: OrderDraft["stockIssues"] = [];
  for (const [vid, qty] of merged) {
    const info = variantInfo.get(vid);
    if (!info) continue;
    const { p, v } = info;
    if (v.stockQty !== null && v.stockQty < qty) stockIssues.push({ variantId: vid, requested: qty, available: Math.max(0, v.stockQty) });
    items.push({
      productId: p.productId,
      variantId: vid,
      productName: p.name,
      variantTitle: p.variants.length > 1 || v.title !== "Default" ? v.title : null,
      sku: v.sku,
      imageUrl: p.imageUrl,
      unitPriceMinor: v.priceMinor,
      quantity: qty,
      lineTotalMinor: v.priceMinor * qty,
    });
  }

  const phone = input.customer.phone ? BdPhone.safeParse(input.customer.phone) : null;
  const districtText = input.customer.district ?? input.customer.area ?? input.customer.address ?? "";
  const district = districtText ? resolveDistrict(districtText) : null;
  const { quote } = await quoteDelivery(tx, workspaceId, district);

  const subtotalMinor = items.reduce((s, i) => s + i.lineTotalMinor, 0);
  const deliveryChargeMinor = quote?.chargeMinor ?? 0;
  const totalMinor = subtotalMinor + deliveryChargeMinor;

  const missingFields: OrderDraft["missingFields"] = [];
  const name = input.customer.name?.trim() || null;
  const address = input.customer.address?.trim() || null;
  if (!name) missingFields.push("name");
  if (!phone?.success) missingFields.push("phone");
  if (!address || address.length < 3) missingFields.push("address");
  if (!district) missingFields.push("district");

  const requiresHumanApproval = guardrails.humanApprovalAboveMinor !== null && totalMinor > guardrails.humanApprovalAboveMinor;

  return {
    ok: true,
    draft: {
      items,
      customer: {
        name,
        phone: phone?.success ? phone.data : null,
        address,
        district: district?.code ?? null,
        area: input.customer.area?.trim() || null,
      },
      deliveryZone: quote ? quote.zone : null,
      subtotalMinor,
      deliveryChargeMinor,
      discountMinor: 0,
      totalMinor,
      paymentMethod: "cod",
      note: input.note?.trim() || null,
      missingFields,
      stockIssues,
      requiresHumanApproval,
      readyForConfirmation: missingFields.length === 0 && stockIssues.length === 0 && items.length > 0,
    },
  };
}
