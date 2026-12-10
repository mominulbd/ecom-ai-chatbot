import { z } from "zod";
import {
  ActorType,
  BdPhone,
  DateRangeQuery,
  DeliveryZoneKind,
  Id,
  IsoDateTime,
  MoneyMinor,
  OrderStatus,
  PageQuery,
  PaymentMethod,
  page,
} from "./common.js";
import { DistrictCode } from "./geo.js";

export const OrderSource = z.enum(["messenger", "instagram", "whatsapp", "comment", "manual"]);
export type OrderSource = z.infer<typeof OrderSource>;

export const OrderItem = z.object({
  id: Id,
  productId: Id.nullable(),
  variantId: Id.nullable(),
  productName: z.string(),
  variantTitle: z.string().nullable(),
  sku: z.string().nullable(),
  imageUrl: z.string().nullable(),
  unitPriceMinor: MoneyMinor,
  quantity: z.number().int().min(1),
  lineTotalMinor: MoneyMinor,
});
export type OrderItem = z.infer<typeof OrderItem>;

export const OrderCustomer = z.object({
  contactId: Id.nullable(),
  name: z.string(),
  phone: z.string(),
  address: z.string(),
  district: z.string().nullable(),
  area: z.string().nullable(),
});
export type OrderCustomer = z.infer<typeof OrderCustomer>;

export const OrderTotals = z.object({
  subtotalMinor: MoneyMinor,
  deliveryChargeMinor: MoneyMinor,
  discountMinor: MoneyMinor,
  totalMinor: MoneyMinor,
});
export type OrderTotals = z.infer<typeof OrderTotals>;

export const OrderEvent = z.object({
  id: Id,
  fromStatus: OrderStatus.nullable(),
  toStatus: OrderStatus,
  actorType: ActorType,
  actor: z.object({ id: Id, name: z.string() }).nullable(),
  note: z.string().nullable(),
  createdAt: IsoDateTime,
});
export type OrderEvent = z.infer<typeof OrderEvent>;

export const Order = z.object({
  id: Id,
  /** Human order number per workspace, shown as "#1042". */
  number: z.number().int(),
  status: OrderStatus,
  source: OrderSource,
  paymentMethod: PaymentMethod,
  paymentStatus: z.enum(["unpaid", "paid", "refunded"]),
  customer: OrderCustomer,
  items: z.array(OrderItem),
  totals: OrderTotals,
  deliveryZone: z.object({ id: Id, kind: DeliveryZoneKind, name: z.string() }).nullable(),
  note: z.string().nullable(),
  internalNote: z.string().nullable(),
  conversationId: Id.nullable(),
  createdByType: ActorType,
  createdBy: z.object({ id: Id, name: z.string() }).nullable(),
  cancelReason: z.string().nullable(),
  events: z.array(OrderEvent),
  confirmedAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type Order = z.infer<typeof Order>;

export const OrderListItem = z.object({
  id: Id,
  number: z.number().int(),
  status: OrderStatus,
  source: OrderSource,
  customerName: z.string(),
  customerPhone: z.string(),
  district: z.string().nullable(),
  itemCount: z.number().int(),
  firstItemName: z.string().nullable(),
  totalMinor: MoneyMinor,
  createdByType: ActorType,
  createdAt: IsoDateTime,
});
export type OrderListItem = z.infer<typeof OrderListItem>;

/** GET /orders */
export const OrderListQuery = PageQuery.extend(DateRangeQuery.shape).extend({
  status: OrderStatus.optional(),
  source: OrderSource.optional(),
  /** Order number, customer name or phone. */
  q: z.string().trim().max(100).optional(),
  contactId: Id.optional(),
});
export type OrderListQuery = z.infer<typeof OrderListQuery>;
export const OrderPage = page(OrderListItem);
export type OrderPage = z.infer<typeof OrderPage>;

/** GET /orders/counts — per-status tab badges. */
export const OrderCounts = z.record(OrderStatus, z.number().int());
export type OrderCounts = z.infer<typeof OrderCounts>;

export const OrderParams = z.object({ orderId: Id });

export const OrderItemInput = z.object({ variantId: Id, quantity: z.int().min(1).max(999) });
export type OrderItemInput = z.infer<typeof OrderItemInput>;

export const OrderCustomerInput = z.object({
  contactId: Id.optional(),
  name: z.string().trim().min(1).max(120),
  phone: BdPhone,
  address: z.string().trim().min(3).max(500),
  district: DistrictCode.optional(),
  area: z.string().trim().max(120).optional(),
});
export type OrderCustomerInput = z.infer<typeof OrderCustomerInput>;

/** POST /orders — manual order (agent). Prices are always recomputed server-side from variants. */
export const CreateOrderBody = z.object({
  customer: OrderCustomerInput,
  items: z.array(OrderItemInput).min(1).max(50),
  /** If omitted, resolved from district (district override > inside/outside Dhaka). */
  deliveryZoneId: Id.optional(),
  /** Manual override of the zone charge. */
  deliveryChargeMinor: MoneyMinor.optional(),
  discountMinor: MoneyMinor.default(0),
  note: z.string().trim().max(1000).optional(),
  internalNote: z.string().trim().max(1000).optional(),
  conversationId: Id.optional(),
  /** Create directly as confirmed (default) or as a draft. */
  status: z.enum(["draft", "confirmed"]).default("confirmed"),
});
export type CreateOrderBody = z.infer<typeof CreateOrderBody>;

/** PATCH /orders/:orderId — editable while draft/confirmed. */
export const UpdateOrderBody = z.object({
  customer: OrderCustomerInput.partial().optional(),
  items: z.array(OrderItemInput).min(1).max(50).optional(),
  deliveryZoneId: Id.nullable().optional(),
  deliveryChargeMinor: MoneyMinor.optional(),
  discountMinor: MoneyMinor.optional(),
  note: z.string().trim().max(1000).nullable().optional(),
  internalNote: z.string().trim().max(1000).nullable().optional(),
});
export type UpdateOrderBody = z.infer<typeof UpdateOrderBody>;

/** POST /orders/:orderId/status — validated against ORDER_STATUS_TRANSITIONS. Stock is restored on cancel/return. */
export const UpdateOrderStatusBody = z.object({
  status: OrderStatus,
  note: z.string().trim().max(500).optional(),
  /** Required when status = cancelled. */
  cancelReason: z.string().trim().max(500).optional(),
});
export type UpdateOrderStatusBody = z.infer<typeof UpdateOrderStatusBody>;

/** POST /orders/quote — compute totals for a cart without creating an order (order form, AI tool). */
export const OrderQuoteBody = z.object({
  items: z.array(OrderItemInput).min(1).max(50),
  district: DistrictCode.optional(),
  deliveryZoneId: Id.optional(),
  discountMinor: MoneyMinor.default(0),
});
export type OrderQuoteBody = z.infer<typeof OrderQuoteBody>;
export const OrderQuoteResponse = OrderTotals.extend({
  items: z.array(OrderItem.omit({ id: true })),
  deliveryZone: z.object({ id: Id, kind: DeliveryZoneKind, name: z.string() }).nullable(),
  stockIssues: z.array(z.object({ variantId: Id, requested: z.number().int(), available: z.number().int() })),
});
export type OrderQuoteResponse = z.infer<typeof OrderQuoteResponse>;

/* ------------------------------ Delivery zones ----------------------------- */

export const DeliveryZone = z.object({
  id: Id,
  kind: DeliveryZoneKind,
  /** District code for kind = district. */
  district: z.string().nullable(),
  name: z.string(),
  chargeMinor: MoneyMinor,
  minDays: z.number().int().nullable(),
  maxDays: z.number().int().nullable(),
  isActive: z.boolean(),
  updatedAt: IsoDateTime,
});
export type DeliveryZone = z.infer<typeof DeliveryZone>;
export const DeliveryZonesResponse = z.object({ items: z.array(DeliveryZone) });
export type DeliveryZonesResponse = z.infer<typeof DeliveryZonesResponse>;

/** POST /delivery-zones — only kind = district can be created (inside/outside Dhaka are seeded per workspace). */
export const CreateDeliveryZoneBody = z.object({
  district: DistrictCode,
  name: z.string().trim().max(80).optional(),
  chargeMinor: MoneyMinor,
  minDays: z.int().min(0).max(30).nullable().optional(),
  maxDays: z.int().min(0).max(30).nullable().optional(),
});
export type CreateDeliveryZoneBody = z.infer<typeof CreateDeliveryZoneBody>;
/** PATCH /delivery-zones/:zoneId */
export const UpdateDeliveryZoneBody = z.object({
  name: z.string().trim().max(80).optional(),
  chargeMinor: MoneyMinor.optional(),
  minDays: z.int().min(0).max(30).nullable().optional(),
  maxDays: z.int().min(0).max(30).nullable().optional(),
  isActive: z.boolean().optional(),
});
export type UpdateDeliveryZoneBody = z.infer<typeof UpdateDeliveryZoneBody>;
export const DeliveryZoneParams = z.object({ zoneId: Id });

/** GET /delivery-zones/resolve?district= — charge for a district (UI + AI tool). */
export const ResolveDeliveryQuery = z.object({ district: DistrictCode });
export const ResolveDeliveryResponse = z.object({ zone: DeliveryZone });
export type ResolveDeliveryResponse = z.infer<typeof ResolveDeliveryResponse>;
