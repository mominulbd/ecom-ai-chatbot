import { z } from "zod";
import { Id, IsoDateTime, MoneyMinor, PageQuery, page } from "./common.js";

/* ---------------------------------- Media ---------------------------------- */

export const MediaPurpose = z.enum(["product_image", "message_attachment", "knowledge_document", "workspace_logo", "avatar"]);
export type MediaPurpose = z.infer<typeof MediaPurpose>;

export const MediaAsset = z.object({
  id: Id,
  kind: z.enum(["image", "audio", "video", "file"]),
  purpose: MediaPurpose,
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  url: z.string().nullable(),
  status: z.enum(["pending", "ready", "failed"]),
  createdAt: IsoDateTime,
});
export type MediaAsset = z.infer<typeof MediaAsset>;

/** POST /media/uploads — returns a presigned PUT URL (direct browser -> S3/R2 upload). */
export const CreateUploadBody = z.object({
  fileName: z.string().min(1).max(255),
  contentType: z.string().min(3).max(120),
  sizeBytes: z.number().int().min(1).max(25 * 1024 * 1024),
  purpose: MediaPurpose,
});
export type CreateUploadBody = z.infer<typeof CreateUploadBody>;
export const CreateUploadResponse = z.object({
  mediaAssetId: Id,
  uploadUrl: z.url(),
  method: z.literal("PUT"),
  headers: z.record(z.string(), z.string()),
  expiresAt: IsoDateTime,
});
export type CreateUploadResponse = z.infer<typeof CreateUploadResponse>;
export const MediaParams = z.object({ mediaId: Id });

/* --------------------------------- Products -------------------------------- */

export const ProductStatus = z.enum(["active", "draft", "archived"]);
export type ProductStatus = z.infer<typeof ProductStatus>;

export const ProductImage = z.object({ id: Id, mediaAssetId: Id.nullable(), url: z.string(), position: z.number().int(), variantId: Id.nullable() });
export type ProductImage = z.infer<typeof ProductImage>;

export const ProductVariant = z.object({
  id: Id,
  sku: z.string().nullable(),
  /** e.g. "M / লাল". */
  title: z.string(),
  /** Option values keyed by option name, e.g. { "সাইজ": "M", "রং": "লাল" }. */
  options: z.record(z.string(), z.string()),
  priceMinor: MoneyMinor,
  compareAtPriceMinor: MoneyMinor.nullable(),
  stockQty: z.number().int(),
  trackStock: z.boolean(),
  isDefault: z.boolean(),
  position: z.number().int(),
});
export type ProductVariant = z.infer<typeof ProductVariant>;

export const Product = z.object({
  id: Id,
  name: z.string(),
  description: z.string().nullable(),
  category: z.string().nullable(),
  status: ProductStatus,
  tags: z.array(z.string()),
  /** Option names in display order, e.g. ["সাইজ", "রং"]; empty = single default variant. */
  optionNames: z.array(z.string()),
  variants: z.array(ProductVariant),
  images: z.array(ProductImage),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type Product = z.infer<typeof Product>;

export const ProductListItem = z.object({
  id: Id,
  name: z.string(),
  category: z.string().nullable(),
  status: ProductStatus,
  imageUrl: z.string().nullable(),
  variantCount: z.number().int(),
  minPriceMinor: MoneyMinor,
  maxPriceMinor: MoneyMinor,
  totalStock: z.number().int(),
  lowStock: z.boolean(),
  updatedAt: IsoDateTime,
});
export type ProductListItem = z.infer<typeof ProductListItem>;

/** GET /products */
export const ProductListQuery = PageQuery.extend({
  q: z.string().trim().max(100).optional(),
  status: ProductStatus.optional(),
  category: z.string().optional(),
  stock: z.enum(["in_stock", "low", "out"]).optional(),
  sort: z.enum(["updated_desc", "name_asc", "price_asc", "price_desc", "stock_asc"]).default("updated_desc"),
});
export type ProductListQuery = z.infer<typeof ProductListQuery>;
export const ProductPage = page(ProductListItem);
export type ProductPage = z.infer<typeof ProductPage>;

export const VariantInput = z.object({
  /** Present when updating an existing variant inside a product PATCH. */
  id: Id.optional(),
  sku: z.string().trim().max(64).nullable().optional(),
  title: z.string().trim().max(120).optional(),
  options: z.record(z.string(), z.string()).default({}),
  priceMinor: MoneyMinor,
  compareAtPriceMinor: MoneyMinor.nullable().optional(),
  stockQty: z.int().min(0).default(0),
  trackStock: z.boolean().default(true),
});
export type VariantInput = z.infer<typeof VariantInput>;

/** POST /products */
export const CreateProductBody = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).nullable().optional(),
  category: z.string().trim().max(80).nullable().optional(),
  status: ProductStatus.default("active"),
  tags: z.array(z.string().trim().max(40)).max(20).default([]),
  optionNames: z.array(z.string().trim().min(1).max(40)).max(3).default([]),
  variants: z.array(VariantInput).min(1).max(100),
  imageMediaIds: z.array(Id).max(10).default([]),
});
export type CreateProductBody = z.infer<typeof CreateProductBody>;

/** PATCH /products/:productId — variants (if sent) are upserted by id; omitted existing variants are kept. */
export const UpdateProductBody = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  category: z.string().trim().max(80).nullable().optional(),
  status: ProductStatus.optional(),
  tags: z.array(z.string().trim().max(40)).max(20).optional(),
  optionNames: z.array(z.string().trim().min(1).max(40)).max(3).optional(),
  /** Upserted by id. New variants (no id) get VariantInput defaults; for existing ones only sent keys change. */
  variants: z.array(VariantInput).min(1).max(100).optional(),
  imageMediaIds: z.array(Id).max(10).optional(),
  /** Variant ids to delete. */
  removeVariantIds: z.array(Id).optional(),
});
export type UpdateProductBody = z.infer<typeof UpdateProductBody>;

export const ProductParams = z.object({ productId: Id });
export const VariantParams = z.object({ productId: Id, variantId: Id });

/** POST /products/:productId/variants */
export const CreateVariantBody = VariantInput.omit({ id: true });
export type CreateVariantBody = z.infer<typeof CreateVariantBody>;
/** PATCH /products/:productId/variants/:variantId */
export const UpdateVariantBody = z.object({
  sku: z.string().trim().max(64).nullable().optional(),
  title: z.string().trim().max(120).optional(),
  options: z.record(z.string(), z.string()).optional(),
  priceMinor: MoneyMinor.optional(),
  compareAtPriceMinor: MoneyMinor.nullable().optional(),
  stockQty: z.int().min(0).optional(),
  trackStock: z.boolean().optional(),
});
export type UpdateVariantBody = z.infer<typeof UpdateVariantBody>;

/** POST /products/:productId/variants/:variantId/stock — set or adjust stock. */
export const AdjustStockBody = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("set"), quantity: z.int().min(0) }),
  z.object({ mode: z.literal("adjust"), delta: z.int() }),
]);
export type AdjustStockBody = z.infer<typeof AdjustStockBody>;

/** POST /products/:productId/images */
export const AddProductImageBody = z.object({ mediaAssetId: Id, variantId: Id.nullable().optional() });
export type AddProductImageBody = z.infer<typeof AddProductImageBody>;
/** PUT /products/:productId/images/order */
export const ReorderImagesBody = z.object({ imageIds: z.array(Id).min(1) });
export type ReorderImagesBody = z.infer<typeof ReorderImagesBody>;
export const ProductImageParams = z.object({ productId: Id, imageId: Id });

export const CategoriesResponse = z.object({ items: z.array(z.object({ name: z.string(), productCount: z.number().int() })) });
export type CategoriesResponse = z.infer<typeof CategoriesResponse>;

/* -------------------------------- CSV import ------------------------------- */

/**
 * POST /products/import — multipart/form-data with field "file" (CSV, UTF-8, max 5 MB) and optional "dryRun=true".
 * Columns (header row, English keys): name, description, category, sku, price (taka, may be Bangla digits),
 * compare_at_price, stock, option1_name, option1_value, option2_name, option2_value, image_url, status.
 * Rows sharing the same `name` become variants of one product. Existing SKUs are updated.
 */
export const CsvImportQuery = z.object({ dryRun: z.stringbool().default(false) });
export const CsvImportRowError = z.object({ row: z.number().int(), column: z.string().nullable(), code: z.string(), message: z.string() });
export type CsvImportRowError = z.infer<typeof CsvImportRowError>;
export const CsvImportResult = z.object({
  dryRun: z.boolean(),
  totalRows: z.number().int(),
  productsCreated: z.number().int(),
  productsUpdated: z.number().int(),
  variantsCreated: z.number().int(),
  variantsUpdated: z.number().int(),
  skipped: z.number().int(),
  errors: z.array(CsvImportRowError),
});
export type CsvImportResult = z.infer<typeof CsvImportResult>;
export const CSV_IMPORT_COLUMNS = [
  "name",
  "description",
  "category",
  "sku",
  "price",
  "compare_at_price",
  "stock",
  "option1_name",
  "option1_value",
  "option2_name",
  "option2_value",
  "image_url",
  "status",
] as const;
