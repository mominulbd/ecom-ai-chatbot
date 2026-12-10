/**
 * AI order drafts (research/09 §4.2): the agent computes a COD draft from the catalog; the worker persists it as an
 * order in `draft` status and asks the customer to confirm with buttons. Only the Confirm postback (never free text
 * parsed by the LLM) confirms it; stock is deducted atomically at that moment.
 */
import { normalizeBdPhone, type MessagingChannel, type QuickReply } from "@ecom/contracts";
import {
  and,
  contacts,
  desc,
  eq,
  nextSequenceValue,
  ORDER_SEQUENCE_START,
  orderEvents,
  orderItems,
  orders,
  productVariants,
  sql,
  type Tx,
} from "@ecom/db";
import { formatBDT, isUuid, type UiLocale } from "@ecom/shared";
import type { OrderDraft } from "../ports/ai.js";
import type { Outbox } from "../lib/realtime.js";
import { notifyMembers } from "./notify.js";

export const ORDER_CONFIRM_PREFIX = "ORDER_CONFIRM:";
export const ORDER_CANCEL_PREFIX = "ORDER_CANCEL:";

export function parseOrderPostback(payload: string | null | undefined): { action: "confirm" | "cancel"; orderId: string } | null {
  if (!payload) return null;
  const action = payload.startsWith(ORDER_CONFIRM_PREFIX) ? "confirm" : payload.startsWith(ORDER_CANCEL_PREFIX) ? "cancel" : null;
  if (!action) return null;
  const orderId = payload.slice(action === "confirm" ? ORDER_CONFIRM_PREFIX.length : ORDER_CANCEL_PREFIX.length).trim();
  return isUuid(orderId) ? { action, orderId } : null;
}

export function orderQuickReplies(orderId: string, locale: UiLocale): QuickReply[] {
  return locale === "bn"
    ? [
        { title: "✅ কনফার্ম", payload: `${ORDER_CONFIRM_PREFIX}${orderId}` },
        { title: "❌ বাতিল", payload: `${ORDER_CANCEL_PREFIX}${orderId}` },
      ]
    : [
        { title: "✅ Confirm", payload: `${ORDER_CONFIRM_PREFIX}${orderId}` },
        { title: "❌ Cancel", payload: `${ORDER_CANCEL_PREFIX}${orderId}` },
      ];
}

const BD_MOBILE = /^01[3-9]\d{8}$/;

/** True when the draft has everything needed to become an order the customer can confirm. */
export function draftIsPersistable(draft: OrderDraft): boolean {
  const c = draft.customer;
  return (
    draft.readyForConfirmation &&
    draft.items.length > 0 &&
    draft.stockIssues.length === 0 &&
    !!c.name?.trim() &&
    !!c.address?.trim() &&
    !!c.phone &&
    BD_MOBILE.test(normalizeBdPhone(c.phone))
  );
}

/**
 * Creates (or replaces) the conversation's open AI draft order. Returns null when the draft is incomplete.
 * One open AI draft per conversation: a revised draft updates it instead of piling up orders.
 */
export async function persistOrderDraft(
  tx: Tx,
  ws: string,
  input: { conversationId: string; contactId: string; channel: MessagingChannel; draft: OrderDraft },
): Promise<{ orderId: string; number: number; totalMinor: number } | null> {
  const { draft } = input;
  if (!draftIsPersistable(draft)) return null;
  const c = draft.customer;
  const fields = {
    customerName: c.name!.trim(),
    customerPhone: normalizeBdPhone(c.phone!),
    shippingAddress: c.address!.trim(),
    district: c.district,
    area: c.area,
    deliveryZoneId: draft.deliveryZone?.id ?? null,
    subtotalMinor: draft.subtotalMinor,
    deliveryChargeMinor: draft.deliveryChargeMinor,
    discountMinor: draft.discountMinor,
    totalMinor: draft.totalMinor,
    note: draft.note,
  };

  const [existing] = await tx
    .select({ id: orders.id, number: orders.number })
    .from(orders)
    .where(and(eq(orders.workspaceId, ws), eq(orders.conversationId, input.conversationId), eq(orders.status, "draft"), eq(orders.createdByType, "ai")))
    .orderBy(desc(orders.createdAt))
    .limit(1)
    .for("update");

  let orderId: string;
  let number: number;
  if (existing) {
    orderId = existing.id;
    number = existing.number;
    await tx.update(orders).set({ ...fields, updatedAt: new Date() }).where(and(eq(orders.workspaceId, ws), eq(orders.id, orderId)));
    await tx.delete(orderItems).where(and(eq(orderItems.workspaceId, ws), eq(orderItems.orderId, orderId)));
  } else {
    number = await nextSequenceValue(tx, ws, "order", ORDER_SEQUENCE_START);
    const [row] = await tx
      .insert(orders)
      .values({
        workspaceId: ws,
        number,
        status: "draft",
        source: input.channel,
        paymentMethod: "cod",
        paymentStatus: "unpaid",
        contactId: input.contactId,
        conversationId: input.conversationId,
        createdByType: "ai",
        ...fields,
      })
      .returning({ id: orders.id });
    if (!row) throw new Error("order insert failed");
    orderId = row.id;
    await tx.insert(orderEvents).values({ workspaceId: ws, orderId, fromStatus: null, toStatus: "draft", actorType: "ai", note: "ai_draft" });
  }

  await tx.insert(orderItems).values(
    draft.items.map((i) => ({
      workspaceId: ws,
      orderId,
      productId: i.productId,
      variantId: i.variantId,
      productName: i.productName,
      variantTitle: i.variantTitle,
      sku: i.sku,
      imageUrl: i.imageUrl,
      unitPriceMinor: i.unitPriceMinor,
      quantity: i.quantity,
      lineTotalMinor: i.lineTotalMinor,
    })),
  );
  return { orderId, number, totalMinor: draft.totalMinor };
}

export type PostbackOutcome =
  | { kind: "confirmed"; orderId: string; number: number; totalMinor: number; text: string }
  | { kind: "cancelled"; orderId: string; number: number; text: string }
  | { kind: "insufficient_stock"; orderId: string; number: number; text: string }
  | { kind: "not_applicable"; text: string };

class InsufficientStock extends Error {}

const TEXT = {
  bn: {
    confirmed: (n: number, total: string) => `ধন্যবাদ! আপনার অর্ডার #${n} কনফার্ম হয়েছে ✅\nমোট: ${total} (ক্যাশ অন ডেলিভারি)। খুব শিগগিরই পাঠানো হবে।`,
    cancelled: (n: number) => `ঠিক আছে, অর্ডার #${n} বাতিল করা হয়েছে।`,
    stock: () => "দুঃখিত, কিছু পণ্যের স্টক এইমাত্র শেষ হয়ে গেছে। আমাদের একজন প্রতিনিধি এখনই আপনাকে সাহায্য করবেন।",
    na: () => "এই অর্ডারটি আগেই আপডেট করা হয়েছে।",
  },
  en: {
    confirmed: (n: number, total: string) => `Thank you! Your order #${n} is confirmed ✅\nTotal: ${total} (cash on delivery). We'll ship it soon.`,
    cancelled: (n: number) => `Okay, order #${n} has been cancelled.`,
    stock: () => "Sorry, some items just went out of stock. A team member will help you right away.",
    na: () => "This order has already been updated.",
  },
};

/** Confirms or cancels the conversation's draft order from the customer's button tap. */
export async function applyOrderPostback(
  tx: Tx,
  outbox: Outbox,
  ws: string,
  input: { conversationId: string; contactId: string; action: "confirm" | "cancel"; orderId: string; locale: UiLocale },
): Promise<PostbackOutcome> {
  const t = TEXT[input.locale];
  const [order] = await tx
    .select()
    .from(orders)
    .where(and(eq(orders.workspaceId, ws), eq(orders.id, input.orderId), eq(orders.conversationId, input.conversationId)))
    .limit(1)
    .for("update");
  if (!order || order.status !== "draft") return { kind: "not_applicable", text: t.na() };
  const now = new Date();

  if (input.action === "cancel") {
    await tx
      .update(orders)
      .set({ status: "cancelled", cancelledAt: now, cancelReason: "customer_cancelled", updatedAt: now })
      .where(and(eq(orders.workspaceId, ws), eq(orders.id, order.id)));
    await tx.insert(orderEvents).values({ workspaceId: ws, orderId: order.id, fromStatus: "draft", toStatus: "cancelled", actorType: "system", note: "customer_cancelled" });
    outbox.inbox({ type: "order.upserted", payload: { orderId: order.id, number: order.number, status: "cancelled", totalMinor: order.totalMinor } });
    return { kind: "cancelled", orderId: order.id, number: order.number, text: t.cancelled(order.number) };
  }

  const items = await tx.select().from(orderItems).where(and(eq(orderItems.workspaceId, ws), eq(orderItems.orderId, order.id)));
  try {
    // Savepoint: a partial deduction is rolled back if any line lacks stock.
    await tx.transaction(async (sp) => {
      for (const item of items) {
        if (!item.variantId) continue;
        const updated = await sp
          .update(productVariants)
          .set({ stockQty: sql`${productVariants.stockQty} - ${item.quantity}`, updatedAt: now })
          .where(
            and(
              eq(productVariants.workspaceId, ws),
              eq(productVariants.id, item.variantId),
              sql`(not ${productVariants.trackStock} or ${productVariants.stockQty} >= ${item.quantity})`,
            ),
          )
          .returning({ id: productVariants.id });
        if (updated.length === 0) throw new InsufficientStock(item.variantId);
      }
    });
  } catch (err) {
    if (err instanceof InsufficientStock) return { kind: "insufficient_stock", orderId: order.id, number: order.number, text: t.stock() };
    throw err;
  }

  await tx
    .update(orders)
    .set({ status: "confirmed", confirmedAt: now, updatedAt: now })
    .where(and(eq(orders.workspaceId, ws), eq(orders.id, order.id)));
  await tx.insert(orderEvents).values({ workspaceId: ws, orderId: order.id, fromStatus: "draft", toStatus: "confirmed", actorType: "system", note: "customer_confirmed" });

  // Remember delivery details on the contact for next time (never overwrite what an agent entered).
  await tx
    .update(contacts)
    .set({
      phone: sql`coalesce(${contacts.phone}, ${order.customerPhone})`,
      address: sql`coalesce(${contacts.address}, ${order.shippingAddress})`,
      district: sql`coalesce(${contacts.district}, ${order.district})`,
      area: sql`coalesce(${contacts.area}, ${order.area})`,
      updatedAt: now,
    })
    .where(and(eq(contacts.workspaceId, ws), eq(contacts.id, input.contactId)));

  outbox.inbox({ type: "order.upserted", payload: { orderId: order.id, number: order.number, status: "confirmed", totalMinor: order.totalMinor } });
  await notifyMembers(tx, outbox, ws, {
    kind: "order_created",
    titleKey: "notifications.orderCreated",
    params: { number: String(order.number), customerName: order.customerName },
    href: `/orders/${order.id}`,
    adminsOnly: true,
  });
  return { kind: "confirmed", orderId: order.id, number: order.number, totalMinor: order.totalMinor, text: t.confirmed(order.number, formatBDT(order.totalMinor, input.locale)) };
}
