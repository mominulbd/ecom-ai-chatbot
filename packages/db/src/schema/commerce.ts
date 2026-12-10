/**
 * Catalog, media, orders and delivery zones.
 * MONEY: every *_minor column is an integer amount of POISHA (1 BDT = 100 poisha), bigint (mode number).
 * Currency is always BDT (Bangladesh-only); no currency column needed in L1.
 */
import { sql } from "drizzle-orm";
import { bigint, boolean, index, integer, jsonb, pgTable, text, uniqueIndex, uuid, vector } from "drizzle-orm/pg-core";
import { createdAt, EMBEDDING_DIMENSIONS, pk, timestamps, tsz } from "./_helpers.js";
import {
  actorType,
  deliveryZoneKind,
  mediaKind,
  mediaStatus,
  orderSource,
  orderStatus,
  paymentMethod,
  paymentStatus,
  productStatus,
} from "./enums.js";
import { users } from "./auth.js";
import { workspaces } from "./tenancy.js";
import { contacts, conversations } from "./inbox.js";

const money = (name: string) => bigint(name, { mode: "number" });

/* ---------------------------------- Media ----------------------------------- */

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    kind: mediaKind("kind").notNull(),
    /** product_image | message_attachment | knowledge_document | workspace_logo | avatar */
    purpose: text("purpose").notNull(),
    bucket: text("bucket").notNull(),
    storageKey: text("storage_key").notNull(),
    fileName: text("file_name"),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull().default(0),
    width: integer("width"),
    height: integer("height"),
    durationSec: integer("duration_sec"),
    checksumSha256: text("checksum_sha256"),
    /** Original provider URL (Meta CDN) for rehosted media. */
    sourceUrl: text("source_url"),
    /** Voice-note transcription. */
    transcript: text("transcript"),
    status: mediaStatus("status").notNull().default("pending"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (t) => [uniqueIndex("media_storage_key_uq").on(t.bucket, t.storageKey), index("media_ws_idx").on(t.workspaceId, t.createdAt.desc())],
);

/* --------------------------------- Products --------------------------------- */

export const products = pgTable(
  "products",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    category: text("category"),
    status: productStatus("status").notNull().default("active"),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    /** Option names in display order, e.g. ["সাইজ", "রং"]. */
    optionNames: jsonb("option_names").$type<string[]>().notNull().default([]),
    /** Catalog text embedding (name, category, tags, description, variants) for hybrid product search. */
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }),
    embeddingModel: text("embedding_model"),
    ...timestamps(),
    deletedAt: tsz("deleted_at"),
  },
  (t) => [
    index("products_ws_status_idx").on(t.workspaceId, t.status, t.updatedAt.desc()),
    index("products_embedding_hnsw").using("hnsw", t.embedding.op("vector_cosine_ops")),
    index("products_name_trgm_idx").using("gin", t.name.op("gin_trgm_ops")),
    index("products_ws_category_idx").on(t.workspaceId, t.category),
  ],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sku: text("sku"),
    title: text("title").notNull().default("Default"),
    options: jsonb("options").$type<Record<string, string>>().notNull().default({}),
    priceMinor: money("price_minor").notNull(),
    compareAtPriceMinor: money("compare_at_price_minor"),
    stockQty: integer("stock_qty").notNull().default(0),
    trackStock: boolean("track_stock").notNull().default(true),
    isDefault: boolean("is_default").notNull().default(false),
    position: integer("position").notNull().default(0),
    ...timestamps(),
    deletedAt: tsz("deleted_at"),
  },
  (t) => [
    index("variants_product_idx").on(t.productId, t.position),
    uniqueIndex("variants_ws_sku_uq")
      .on(t.workspaceId, t.sku)
      .where(sql`${t.sku} is not null and ${t.deletedAt} is null`),
  ],
);

export const productImages = pgTable(
  "product_images",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    mediaAssetId: uuid("media_asset_id").references(() => mediaAssets.id, { onDelete: "set null" }),
    /** Public URL (R2 public bucket/CDN) or external URL from CSV import. */
    url: text("url").notNull(),
    alt: text("alt"),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("product_images_product_idx").on(t.productId, t.position)],
);

/* ------------------------------ Delivery zones ------------------------------ */

/**
 * Charges per zone. Each workspace has exactly one inside_dhaka and one outside_dhaka row (seeded on workspace
 * creation) plus optional per-district overrides. Resolution: district override > inside_dhaka (district = dhaka)
 * > outside_dhaka.
 */
export const deliveryZones = pgTable(
  "delivery_zones",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    kind: deliveryZoneKind("kind").notNull(),
    district: text("district"),
    name: text("name").notNull(),
    chargeMinor: money("charge_minor").notNull(),
    minDays: integer("min_days"),
    maxDays: integer("max_days"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("zones_ws_kind_uq")
      .on(t.workspaceId, t.kind)
      .where(sql`${t.kind} <> 'district'`),
    uniqueIndex("zones_ws_district_uq")
      .on(t.workspaceId, t.district)
      .where(sql`${t.kind} = 'district'`),
  ],
);

/* ---------------------------------- Orders ---------------------------------- */

export const orders = pgTable(
  "orders",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    /** Per-workspace number from workspace_sequences('order'), starting at 1001. */
    number: integer("number").notNull(),
    status: orderStatus("status").notNull().default("draft"),
    source: orderSource("source").notNull().default("manual"),
    paymentMethod: paymentMethod("payment_method").notNull().default("cod"),
    paymentStatus: paymentStatus("payment_status").notNull().default("unpaid"),
    contactId: uuid("contact_id").references(() => contacts.id, { onDelete: "set null" }),
    conversationId: uuid("conversation_id").references(() => conversations.id, { onDelete: "set null" }),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone").notNull(),
    shippingAddress: text("shipping_address").notNull(),
    district: text("district"),
    area: text("area"),
    deliveryZoneId: uuid("delivery_zone_id").references(() => deliveryZones.id, { onDelete: "set null" }),
    subtotalMinor: money("subtotal_minor").notNull().default(0),
    deliveryChargeMinor: money("delivery_charge_minor").notNull().default(0),
    discountMinor: money("discount_minor").notNull().default(0),
    totalMinor: money("total_minor").notNull().default(0),
    note: text("note"),
    internalNote: text("internal_note"),
    createdByType: actorType("created_by_type").notNull().default("user"),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    cancelReason: text("cancel_reason"),
    confirmedAt: tsz("confirmed_at"),
    shippedAt: tsz("shipped_at"),
    deliveredAt: tsz("delivered_at"),
    cancelledAt: tsz("cancelled_at"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("orders_ws_number_uq").on(t.workspaceId, t.number),
    index("orders_ws_status_idx").on(t.workspaceId, t.status, t.createdAt.desc()),
    index("orders_ws_created_idx").on(t.workspaceId, t.createdAt.desc()),
    index("orders_ws_phone_idx").on(t.workspaceId, t.customerPhone),
    index("orders_contact_idx").on(t.contactId),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    variantId: uuid("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
    /** Snapshots at order time. */
    productName: text("product_name").notNull(),
    variantTitle: text("variant_title"),
    sku: text("sku"),
    imageUrl: text("image_url"),
    unitPriceMinor: money("unit_price_minor").notNull(),
    quantity: integer("quantity").notNull(),
    lineTotalMinor: money("line_total_minor").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

/** Status timeline. */
export const orderEvents = pgTable(
  "order_events",
  {
    id: pk(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    fromStatus: orderStatus("from_status"),
    toStatus: orderStatus("to_status").notNull(),
    actorType: actorType("actor_type").notNull(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("order_events_order_idx").on(t.orderId, t.createdAt)],
);
