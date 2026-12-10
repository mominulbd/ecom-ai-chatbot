import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import {
  OrderStatus,
  type CreateOrderBody,
  type Order,
  type OrderCounts,
  type OrderItem,
  type OrderListItem,
  type OrderListQuery,
  type OrderPage,
  type OrderQuoteBody,
  type OrderQuoteResponse,
  type OrderSource,
  type UpdateOrderBody,
  type UpdateOrderStatusBody,
} from "@ecom/contracts";
import {
  and,
  asc,
  contacts,
  conversations,
  deliveryZones,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  nextSequenceValue,
  ORDER_SEQUENCE_START,
  orderEvents,
  orderItems,
  orders,
  productImages,
  products,
  productVariants,
  sql,
  users,
  type Tx,
} from "@ecom/db";
import { AppError, maskPii, type ApiEnv, type Logger } from "@ecom/shared";
import type { SQL } from "drizzle-orm";
import { API_ENV, APP_LOGGER } from "../../config/config.module.js";
import { REDIS } from "../../redis/redis.module.js";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { decodeCursor, encodeCursor, escapeLike, queueInboxEvent, writeAudit } from "../catalog/commerce-shared.js";
import { DeliveryService } from "../delivery/delivery.service.js";
import {
  assertTransition,
  computeTotals,
  dhakaDayEnd,
  dhakaDayStart,
  isEditable,
  isStockCommitted,
  mergeItems,
  parseOrderNumber,
  paymentStatusAfter,
  phoneSearchDigits,
  statusTimestamps,
  stockDelta,
  stockEffect,
} from "./order-logic.js";

type OrderRow = typeof orders.$inferSelect;
type ZoneRow = typeof deliveryZones.$inferSelect;
type PricedItem = Omit<OrderItem, "id">;

interface KeysetCursor extends Record<string, unknown> {
  t: string;
  id: string;
}
function isKeysetCursor(v: Record<string, unknown>): v is KeysetCursor {
  return typeof v["t"] === "string" && typeof v["id"] === "string" && !Number.isNaN(Date.parse(v["t"] as string));
}

const IDEMPOTENCY_TTL_SEC = 24 * 3600;

@Injectable()
export class OrdersService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly delivery: DeliveryService,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(APP_LOGGER) private readonly log: Logger,
  ) {}

  private get actorType(): "user" | "platform_admin" {
    return this.tenant.impersonationId ? "platform_admin" : "user";
  }

  /* --------------------------------- reads --------------------------------- */

  async list(q: OrderListQuery): Promise<OrderPage> {
    const ws = this.tenant.workspaceId;
    const cursor = decodeCursor(q.cursor, isKeysetCursor);
    const where: SQL[] = [eq(orders.workspaceId, ws)];
    if (q.status) where.push(eq(orders.status, q.status));
    if (q.source) where.push(eq(orders.source, q.source));
    if (q.contactId) where.push(eq(orders.contactId, q.contactId));
    if (q.from) where.push(gte(orders.createdAt, dhakaDayStart(q.from)));
    if (q.to) where.push(lt(orders.createdAt, dhakaDayEnd(q.to)));
    if (q.q) {
      const ors: SQL[] = [sql`${orders.customerName} ilike ${`%${escapeLike(q.q)}%`}`];
      const num = parseOrderNumber(q.q);
      if (num !== null) ors.push(eq(orders.number, num));
      const phone = phoneSearchDigits(q.q);
      if (phone) ors.push(sql`${orders.customerPhone} like ${`%${escapeLike(phone)}%`}`);
      where.push(sql`(${sql.join(ors, sql` or `)})`);
    }
    if (cursor) {
      where.push(sql`(${orders.createdAt}, ${orders.id}) < (${new Date(cursor.t)}, ${cursor.id})`);
    }

    return this.tenant.run(async (tx) => {
      const rows = await tx
        .select({
          id: orders.id,
          number: orders.number,
          status: orders.status,
          source: orders.source,
          customerName: orders.customerName,
          customerPhone: orders.customerPhone,
          district: orders.district,
          totalMinor: orders.totalMinor,
          createdByType: orders.createdByType,
          createdAt: orders.createdAt,
          itemCount: sql<number>`(select coalesce(sum(${orderItems.quantity}), 0) from ${orderItems} where ${orderItems.orderId} = ${orders.id})`.mapWith(Number),
          firstItemName: sql<
            string | null
          >`(select ${orderItems.productName} from ${orderItems} where ${orderItems.orderId} = ${orders.id} order by ${orderItems.createdAt}, ${orderItems.id} limit 1)`,
        })
        .from(orders)
        .where(and(...where))
        .orderBy(desc(orders.createdAt), desc(orders.id))
        .limit(q.limit + 1);

      const page = rows.slice(0, q.limit);
      const items: OrderListItem[] = page.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
      const last = page[page.length - 1];
      return {
        items,
        nextCursor: rows.length > q.limit && last ? encodeCursor({ t: last.createdAt.toISOString(), id: last.id }) : null,
      };
    });
  }

  async counts(): Promise<OrderCounts> {
    const ws = this.tenant.workspaceId;
    const rows = await this.tenant.run((tx) =>
      tx
        .select({ status: orders.status, n: sql<number>`count(*)::int`.mapWith(Number) })
        .from(orders)
        .where(eq(orders.workspaceId, ws))
        .groupBy(orders.status),
    );
    const out = Object.fromEntries(OrderStatus.options.map((s) => [s, 0])) as OrderCounts;
    for (const r of rows) out[r.status] = r.n;
    return out;
  }

  get(orderId: string): Promise<Order> {
    return this.tenant.run((tx) => this.load(tx, orderId));
  }

  private async orderRow(tx: Tx, orderId: string, lock = false): Promise<OrderRow> {
    const base = tx
      .select()
      .from(orders)
      .where(and(eq(orders.workspaceId, this.tenant.workspaceId), eq(orders.id, orderId)))
      .limit(1);
    const [row] = lock ? await base.for("update") : await base;
    if (!row) throw AppError.notFound("Order", orderId);
    return row;
  }

  async load(tx: Tx, orderId: string): Promise<Order> {
    const ws = this.tenant.workspaceId;
    const o = await this.orderRow(tx, orderId);
    const items = await tx
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.workspaceId, ws), eq(orderItems.orderId, orderId)))
      .orderBy(asc(orderItems.createdAt), asc(orderItems.id));
    const events = await tx
      .select({ e: orderEvents, actorName: users.name })
      .from(orderEvents)
      .leftJoin(users, eq(users.id, orderEvents.actorUserId))
      .where(and(eq(orderEvents.workspaceId, ws), eq(orderEvents.orderId, orderId)))
      .orderBy(asc(orderEvents.createdAt), asc(orderEvents.id));
    const zone = o.deliveryZoneId
      ? (await tx.select().from(deliveryZones).where(and(eq(deliveryZones.workspaceId, ws), eq(deliveryZones.id, o.deliveryZoneId))).limit(1))[0]
      : undefined;
    const creator = o.createdByUserId ? (await tx.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, o.createdByUserId)).limit(1))[0] : undefined;

    return {
      id: o.id,
      number: o.number,
      status: o.status,
      source: o.source,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      customer: {
        contactId: o.contactId,
        name: o.customerName,
        phone: o.customerPhone,
        address: o.shippingAddress,
        district: o.district,
        area: o.area,
      },
      items: items.map((i) => ({
        id: i.id,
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
      totals: {
        subtotalMinor: o.subtotalMinor,
        deliveryChargeMinor: o.deliveryChargeMinor,
        discountMinor: o.discountMinor,
        totalMinor: o.totalMinor,
      },
      deliveryZone: zone ? { id: zone.id, kind: zone.kind, name: zone.name } : null,
      note: o.note,
      internalNote: o.internalNote,
      conversationId: o.conversationId,
      createdByType: o.createdByType,
      createdBy: creator ?? null,
      cancelReason: o.cancelReason,
      events: events.map(({ e, actorName }) => ({
        id: e.id,
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        actorType: e.actorType,
        actor: e.actorUserId && actorName ? { id: e.actorUserId, name: actorName } : null,
        note: e.note,
        createdAt: e.createdAt.toISOString(),
      })),
      confirmedAt: o.confirmedAt?.toISOString() ?? null,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
    };
  }

  /* --------------------------------- quote --------------------------------- */

  async quote(body: OrderQuoteBody): Promise<OrderQuoteResponse> {
    return this.tenant.run(async (tx) => {
      const { items, stockIssues } = await this.priceItems(tx, body.items);
      let zone: ZoneRow | null = null;
      if (body.deliveryZoneId) zone = await this.delivery.zoneById(tx, body.deliveryZoneId);
      else zone = await this.delivery.resolveIn(tx, body.district);
      const totals = computeTotals({ lines: items, deliveryChargeMinor: zone?.chargeMinor ?? 0, discountMinor: body.discountMinor });
      return {
        ...totals,
        items,
        deliveryZone: zone ? { id: zone.id, kind: zone.kind, name: zone.name } : null,
        stockIssues,
      };
    });
  }

  /* -------------------------------- create --------------------------------- */

  async create(body: CreateOrderBody, idempotencyKey?: string): Promise<Order> {
    const ws = this.tenant.workspaceId;
    const idemKey = idempotencyKey ? `${this.env.REDIS_PREFIX}:idem:order:${ws}:${idempotencyKey}` : null;
    if (idemKey) {
      const replay = await this.claimIdempotency(idemKey);
      if (replay) return this.get(replay);
    }

    try {
      const order = await this.tenant.run(async (tx) => {
        // Conversation link (AI/agent orders from the inbox) decides the source and default contact.
        let source: OrderSource = "manual";
        let contactId = body.customer.contactId ?? null;
        if (body.conversationId) {
          const [conv] = await tx
            .select({ id: conversations.id, channel: conversations.channel, contactId: conversations.contactId })
            .from(conversations)
            .where(and(eq(conversations.workspaceId, ws), eq(conversations.id, body.conversationId)))
            .limit(1);
          if (!conv) throw AppError.validation({ conversationId: ["unknown_conversation"] });
          if (conv.channel === "messenger" || conv.channel === "instagram" || conv.channel === "whatsapp") source = conv.channel;
          contactId ??= conv.contactId;
        }
        if (contactId) await this.assertContact(tx, contactId);

        const { items, stockIssues } = await this.priceItems(tx, body.items);
        const zone = await this.resolveZoneForOrder(tx, body.customer.district ?? null, body.deliveryZoneId ?? null, body.deliveryChargeMinor);
        const totals = computeTotals({ lines: items, deliveryChargeMinor: zone.chargeMinor, discountMinor: body.discountMinor });

        if (body.status === "confirmed") {
          if (stockIssues.length) throw this.insufficient(stockIssues);
          await this.deductStock(tx, mergeItems(body.items));
        }

        const number = await nextSequenceValue(tx, ws, "order", ORDER_SEQUENCE_START);
        const now = new Date();
        const [row] = await tx
          .insert(orders)
          .values({
            workspaceId: ws,
            number,
            status: body.status,
            source,
            paymentMethod: "cod",
            paymentStatus: "unpaid",
            contactId,
            conversationId: body.conversationId ?? null,
            customerName: body.customer.name,
            customerPhone: body.customer.phone,
            shippingAddress: body.customer.address,
            district: body.customer.district ?? null,
            area: body.customer.area?.trim() || null,
            deliveryZoneId: zone.zone?.id ?? null,
            ...totals,
            note: body.note?.trim() || null,
            internalNote: body.internalNote?.trim() || null,
            createdByType: this.actorType,
            createdByUserId: this.tenant.request.user?.id ?? null,
            ...(body.status === "confirmed" ? { confirmedAt: now } : {}),
          })
          .returning();
        if (!row) throw new Error("order insert failed");

        await tx.insert(orderItems).values(items.map((i) => ({ workspaceId: ws, orderId: row.id, ...i })));
        await tx.insert(orderEvents).values({
          workspaceId: ws,
          orderId: row.id,
          fromStatus: null,
          toStatus: body.status,
          actorType: this.actorType,
          actorUserId: this.tenant.request.user?.id ?? null,
          note: null,
        });
        await writeAudit(tx, this.tenant, {
          action: "order.created",
          targetType: "order",
          targetId: row.id,
          diff: { number, status: body.status, totalMinor: totals.totalMinor, items: items.length, phone: maskPii(body.customer.phone) },
        });
        await queueInboxEvent(tx, ws, { type: "order.upserted", payload: { orderId: row.id, number, status: row.status, totalMinor: row.totalMinor } });
        return this.load(tx, row.id);
      });
      if (idemKey) await this.storeIdempotency(idemKey, order.id);
      this.log.info({ orderId: order.id, number: order.number, status: order.status }, "order created");
      return order;
    } catch (err) {
      if (idemKey) await this.redis.del(idemKey).catch(() => undefined);
      throw err;
    }
  }

  /* -------------------------------- update --------------------------------- */

  async update(orderId: string, body: UpdateOrderBody): Promise<Order> {
    const ws = this.tenant.workspaceId;
    return this.tenant.run(async (tx) => {
      const o = await this.orderRow(tx, orderId, true);
      const touchesCommerce =
        body.items !== undefined ||
        body.customer !== undefined ||
        body.deliveryZoneId !== undefined ||
        body.deliveryChargeMinor !== undefined ||
        body.discountMinor !== undefined;
      if (touchesCommerce && !isEditable(o.status)) {
        throw new AppError("INVALID_STATUS_TRANSITION", `Order ${o.number} can no longer be edited (status ${o.status})`, {
          details: { reason: "NOT_EDITABLE", status: o.status },
        });
      }

      const set: Partial<typeof orders.$inferInsert> = { updatedAt: new Date() };
      const changed: string[] = [];

      if (body.customer) {
        const c = body.customer;
        if (c.contactId !== undefined) {
          await this.assertContact(tx, c.contactId);
          set.contactId = c.contactId;
        }
        if (c.name !== undefined) set.customerName = c.name;
        if (c.phone !== undefined) set.customerPhone = c.phone;
        if (c.address !== undefined) set.shippingAddress = c.address;
        if (c.district !== undefined) set.district = c.district;
        if (c.area !== undefined) set.area = c.area.trim() || null;
        changed.push("customer");
      }
      if (body.note !== undefined) {
        set.note = body.note?.trim() || null;
        changed.push("note");
      }
      if (body.internalNote !== undefined) {
        set.internalNote = body.internalNote?.trim() || null;
        changed.push("internalNote");
      }

      if (touchesCommerce) {
        const currentItems = await tx
          .select()
          .from(orderItems)
          .where(and(eq(orderItems.workspaceId, ws), eq(orderItems.orderId, orderId)));

        let lines: Array<{ unitPriceMinor: number; quantity: number }> = currentItems;
        let newItems: PricedItem[] | null = null;
        if (body.items) {
          const priced = await this.priceItems(tx, body.items);
          newItems = priced.items;
          lines = priced.items;
          if (isStockCommitted(o.status)) {
            const delta = stockDelta(
              currentItems.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
              mergeItems(body.items),
            );
            const take = [...delta].filter(([, d]) => d > 0).map(([variantId, quantity]) => ({ variantId, quantity }));
            const give = [...delta].filter(([, d]) => d < 0).map(([variantId, d]) => ({ variantId, quantity: -d }));
            await this.restock(tx, give);
            await this.deductStock(tx, take);
          }
          changed.push("items");
        }

        // Delivery: explicit charge > explicit zone > re-resolve when district changes > keep.
        const district = body.customer?.district !== undefined ? body.customer.district : o.district;
        let deliveryChargeMinor = o.deliveryChargeMinor;
        if (body.deliveryZoneId !== undefined || body.customer?.district !== undefined || body.deliveryChargeMinor !== undefined) {
          const zoneId = body.deliveryZoneId !== undefined ? body.deliveryZoneId : body.customer?.district !== undefined ? null : o.deliveryZoneId;
          const resolved = await this.resolveZoneForOrder(tx, district ?? null, zoneId, body.deliveryChargeMinor);
          set.deliveryZoneId = resolved.zone?.id ?? null;
          deliveryChargeMinor = resolved.chargeMinor;
          changed.push("delivery");
        }
        const discountMinor = body.discountMinor ?? o.discountMinor;
        if (body.discountMinor !== undefined) changed.push("discount");
        const totals = computeTotals({ lines, deliveryChargeMinor, discountMinor });
        Object.assign(set, totals);

        if (newItems) {
          await tx.delete(orderItems).where(and(eq(orderItems.workspaceId, ws), eq(orderItems.orderId, orderId)));
          await tx.insert(orderItems).values(newItems.map((i) => ({ workspaceId: ws, orderId, ...i })));
        }
      }

      const [row] = await tx.update(orders).set(set).where(and(eq(orders.workspaceId, ws), eq(orders.id, orderId))).returning();
      if (!row) throw AppError.notFound("Order", orderId);
      await writeAudit(tx, this.tenant, {
        action: "order.updated",
        targetType: "order",
        targetId: orderId,
        diff: { number: o.number, fields: changed, totalBefore: o.totalMinor, totalAfter: row.totalMinor },
      });
      await queueInboxEvent(tx, ws, { type: "order.upserted", payload: { orderId, number: row.number, status: row.status, totalMinor: row.totalMinor } });
      return this.load(tx, orderId);
    });
  }

  /* --------------------------------- status -------------------------------- */

  /**
   * Validated status change. Confirming a draft (e.g. an AI order draft from a conversation) deducts stock;
   * cancelling a confirmed/packed order or returning a shipped/delivered one restores it.
   */
  async changeStatus(orderId: string, body: UpdateOrderStatusBody): Promise<Order> {
    const ws = this.tenant.workspaceId;
    if (body.status === "cancelled" && !body.cancelReason?.trim()) throw AppError.validation({ cancelReason: ["required"] });

    return this.tenant.run(async (tx) => {
      const o = await this.orderRow(tx, orderId, true);
      if (o.status === body.status) return this.load(tx, orderId);
      assertTransition(o.status, body.status);

      const items = await tx
        .select({ variantId: orderItems.variantId, quantity: orderItems.quantity })
        .from(orderItems)
        .where(and(eq(orderItems.workspaceId, ws), eq(orderItems.orderId, orderId)));
      const lines = mergeItems(items.filter((i): i is { variantId: string; quantity: number } => Boolean(i.variantId)));

      const effect = stockEffect(o.status, body.status);
      if (effect === "deduct") await this.deductStock(tx, lines);
      else if (effect === "restock") await this.restock(tx, lines);

      const now = new Date();
      const [row] = await tx
        .update(orders)
        .set({
          status: body.status,
          ...statusTimestamps(body.status, now),
          paymentStatus: paymentStatusAfter(body.status, o.paymentStatus),
          ...(body.status === "cancelled" ? { cancelReason: body.cancelReason!.trim() } : {}),
          updatedAt: now,
        })
        .where(and(eq(orders.workspaceId, ws), eq(orders.id, orderId)))
        .returning();
      if (!row) throw AppError.notFound("Order", orderId);

      await tx.insert(orderEvents).values({
        workspaceId: ws,
        orderId,
        fromStatus: o.status,
        toStatus: body.status,
        actorType: this.actorType,
        actorUserId: this.tenant.request.user?.id ?? null,
        note: (body.status === "cancelled" ? body.cancelReason?.trim() : body.note?.trim()) || null,
      });
      await writeAudit(tx, this.tenant, {
        action: "order.status_changed",
        targetType: "order",
        targetId: orderId,
        diff: { number: o.number, from: o.status, to: body.status, stock: effect },
        ...(body.cancelReason ? { reason: body.cancelReason } : {}),
      });
      await queueInboxEvent(tx, ws, { type: "order.upserted", payload: { orderId, number: row.number, status: row.status, totalMinor: row.totalMinor } });
      return this.load(tx, orderId);
    });
  }

  /* -------------------------------- helpers -------------------------------- */

  /** Server-side pricing from live variants (+ snapshot fields). Reports stock shortfalls without throwing. */
  private async priceItems(
    tx: Tx,
    input: ReadonlyArray<{ variantId: string; quantity: number }>,
  ): Promise<{ items: PricedItem[]; stockIssues: Array<{ variantId: string; requested: number; available: number }> }> {
    const ws = this.tenant.workspaceId;
    const merged = mergeItems(input);
    const ids = merged.map((m) => m.variantId);
    const rows = await tx
      .select({
        variantId: productVariants.id,
        productId: products.id,
        productName: products.name,
        productStatus: products.status,
        title: productVariants.title,
        sku: productVariants.sku,
        priceMinor: productVariants.priceMinor,
        stockQty: productVariants.stockQty,
        trackStock: productVariants.trackStock,
        isDefault: productVariants.isDefault,
        optionCount: sql<number>`jsonb_array_length(${products.optionNames})`.mapWith(Number),
        imageUrl: sql<string | null>`coalesce(
          (select ${productImages.url} from ${productImages} where ${productImages.productId} = ${products.id} and ${productImages.variantId} = ${productVariants.id} order by ${productImages.position} limit 1),
          (select ${productImages.url} from ${productImages} where ${productImages.productId} = ${products.id} order by ${productImages.position} limit 1))`,
      })
      .from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(
        and(
          eq(productVariants.workspaceId, ws),
          inArray(productVariants.id, ids),
          isNull(productVariants.deletedAt),
          isNull(products.deletedAt),
        ),
      );
    const byId = new Map(rows.map((r) => [r.variantId, r]));
    const fieldErrors: Record<string, string[]> = {};
    input.forEach((it, i) => {
      const r = byId.get(it.variantId);
      if (!r) fieldErrors[`items.${i}.variantId`] = ["unknown_variant"];
      else if (r.productStatus === "archived") fieldErrors[`items.${i}.variantId`] = ["product_archived"];
    });
    if (Object.keys(fieldErrors).length) throw AppError.validation(fieldErrors);

    const items: PricedItem[] = [];
    const stockIssues: Array<{ variantId: string; requested: number; available: number }> = [];
    for (const m of merged) {
      const r = byId.get(m.variantId)!;
      items.push({
        productId: r.productId,
        variantId: r.variantId,
        productName: r.productName,
        variantTitle: r.optionCount > 0 ? r.title : null,
        sku: r.sku,
        imageUrl: r.imageUrl,
        unitPriceMinor: r.priceMinor,
        quantity: m.quantity,
        lineTotalMinor: r.priceMinor * m.quantity,
      });
      if (r.trackStock && r.stockQty < m.quantity) stockIssues.push({ variantId: r.variantId, requested: m.quantity, available: Math.max(0, r.stockQty) });
    }
    return { items, stockIssues };
  }

  /** Locks variants (id order, avoids deadlocks) and deducts tracked stock; INSUFFICIENT_STOCK if any line is short. */
  private async deductStock(tx: Tx, lines: ReadonlyArray<{ variantId: string; quantity: number }>): Promise<void> {
    if (!lines.length) return;
    const ws = this.tenant.workspaceId;
    const ids = [...new Set(lines.map((l) => l.variantId))].sort();
    const rows = await tx
      .select({ id: productVariants.id, stockQty: productVariants.stockQty, trackStock: productVariants.trackStock, deletedAt: productVariants.deletedAt })
      .from(productVariants)
      .where(and(eq(productVariants.workspaceId, ws), inArray(productVariants.id, ids)))
      .orderBy(asc(productVariants.id))
      .for("update");
    const byId = new Map(rows.map((r) => [r.id, r]));
    const issues: Array<{ variantId: string; requested: number; available: number }> = [];
    for (const l of lines) {
      const r = byId.get(l.variantId);
      if (!r || r.deletedAt) issues.push({ variantId: l.variantId, requested: l.quantity, available: 0 });
      else if (r.trackStock && r.stockQty < l.quantity) issues.push({ variantId: l.variantId, requested: l.quantity, available: Math.max(0, r.stockQty) });
    }
    if (issues.length) throw this.insufficient(issues);
    for (const l of lines) {
      const r = byId.get(l.variantId)!;
      if (!r.trackStock) continue;
      await tx
        .update(productVariants)
        .set({ stockQty: sql`${productVariants.stockQty} - ${l.quantity}`, updatedAt: new Date() })
        .where(and(eq(productVariants.workspaceId, ws), eq(productVariants.id, l.variantId)));
    }
  }

  /** Puts units back for tracked variants (also soft-deleted ones, so history stays consistent). */
  private async restock(tx: Tx, lines: ReadonlyArray<{ variantId: string; quantity: number }>): Promise<void> {
    const ws = this.tenant.workspaceId;
    for (const l of [...lines].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
      if (l.quantity <= 0) continue;
      await tx
        .update(productVariants)
        .set({ stockQty: sql`${productVariants.stockQty} + ${l.quantity}`, updatedAt: new Date() })
        .where(and(eq(productVariants.workspaceId, ws), eq(productVariants.id, l.variantId), eq(productVariants.trackStock, true)));
    }
  }

  private insufficient(items: Array<{ variantId: string; requested: number; available: number }>): AppError {
    return new AppError("INSUFFICIENT_STOCK", "Not enough stock for one or more items", { details: { items } });
  }

  /**
   * Zone + charge for an order. Explicit zone id > district resolution; an explicit charge overrides the zone's.
   * Without a district or zone the caller must pass a charge.
   */
  private async resolveZoneForOrder(
    tx: Tx,
    district: string | null,
    zoneId: string | null,
    chargeOverride: number | undefined,
  ): Promise<{ zone: ZoneRow | null; chargeMinor: number }> {
    let zone: ZoneRow | null = null;
    if (zoneId) {
      zone = await this.delivery.zoneById(tx, zoneId);
      if (!zone.isActive && chargeOverride === undefined) throw AppError.validation({ deliveryZoneId: ["zone_inactive"] });
    } else if (district) {
      zone = await this.delivery.resolveIn(tx, district);
    }
    if (chargeOverride !== undefined) return { zone, chargeMinor: chargeOverride };
    if (zone) return { zone, chargeMinor: zone.chargeMinor };
    if (!district) throw AppError.validation({ "customer.district": ["required_for_delivery_charge"] });
    throw new AppError("PRECONDITION_FAILED", `No active delivery zone covers ${district}`, { details: { reason: "NO_DELIVERY_ZONE", district } });
  }

  private async assertContact(tx: Tx, contactId: string): Promise<void> {
    const [c] = await tx
      .select({ id: contacts.id })
      .from(contacts)
      .where(and(eq(contacts.workspaceId, this.tenant.workspaceId), eq(contacts.id, contactId), isNull(contacts.deletedAt)))
      .limit(1);
    if (!c) throw AppError.validation({ "customer.contactId": ["unknown_contact"] });
  }

  /** Returns an existing order id for a replayed key, or null after claiming the key. Redis errors disable idempotency. */
  private async claimIdempotency(key: string): Promise<string | null> {
    try {
      const claimed = await this.redis.set(key, "pending", "EX", 120, "NX");
      if (claimed === "OK") return null;
      const existing = await this.redis.get(key);
      if (existing && existing !== "pending") return existing;
      throw AppError.conflict("The same order is already being created", { reason: "IDEMPOTENCY_IN_PROGRESS" });
    } catch (err) {
      if (err instanceof AppError) throw err;
      this.log.warn({ err: (err as Error).message }, "idempotency store unavailable");
      return null;
    }
  }

  private async storeIdempotency(key: string, orderId: string): Promise<void> {
    await this.redis.set(key, orderId, "EX", IDEMPOTENCY_TTL_SEC).catch((err: Error) => this.log.warn({ err: err.message }, "idempotency store failed"));
  }
}
