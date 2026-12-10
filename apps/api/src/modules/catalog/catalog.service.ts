import { Injectable } from "@nestjs/common";
import type {
  AddProductImageBody,
  AdjustStockBody,
  CategoriesResponse,
  CreateProductBody,
  CreateVariantBody,
  Product,
  ProductListItem,
  ProductListQuery,
  ProductPage,
  ProductVariant,
  ReorderImagesBody,
  UpdateProductBody,
  UpdateVariantBody,
  VariantInput,
} from "@ecom/contracts";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  mediaAssets,
  ne,
  or,
  productImages,
  products,
  productVariants,
  sql,
  type Tx,
} from "@ecom/db";
import type { SQL } from "drizzle-orm";
import { AppError } from "@ecom/shared";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { decodeCursor, encodeCursor, escapeLike, isUniqueViolation, writeAudit } from "./commerce-shared.js";
import { MediaService } from "./media.service.js";
import { ProductEmbedder } from "./product-embed.js";
import { LOW_STOCK_THRESHOLD, normalizeSku, validateOptionNames, validateVariantSet, variantTitle } from "./product-rules.js";

type ProductRow = typeof products.$inferSelect;
type VariantRow = typeof productVariants.$inferSelect;
type ImageRow = typeof productImages.$inferSelect;

/** Product PATCH after `onlyProvided`; variant items carry the set of keys the client actually sent. */
export type ProductPatch = Partial<UpdateProductBody> & { variantKeys?: Array<Set<string>> };

const MAX_IMAGES = 10;

function isOffsetCursor(v: Record<string, unknown>): v is { o: number } {
  return typeof v["o"] === "number" && Number.isInteger(v["o"]) && (v["o"] as number) >= 0;
}

function variantDto(v: VariantRow): ProductVariant {
  return {
    id: v.id,
    sku: v.sku,
    title: v.title,
    options: v.options,
    priceMinor: v.priceMinor,
    compareAtPriceMinor: v.compareAtPriceMinor,
    stockQty: v.stockQty,
    trackStock: v.trackStock,
    isDefault: v.isDefault,
    position: v.position,
  };
}

function productDto(p: ProductRow, variants: VariantRow[], images: ImageRow[]): Product {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    category: p.category,
    status: p.status,
    tags: p.tags,
    optionNames: p.optionNames,
    variants: variants.map(variantDto),
    images: images.map((i) => ({ id: i.id, mediaAssetId: i.mediaAssetId, url: i.url, position: i.position, variantId: i.variantId })),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

function cleanTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tags) {
    const v = t.trim();
    if (v && !seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase());
      out.push(v);
    }
  }
  return out;
}

function emptyToNull(v: string | null | undefined): string | null {
  const s = v?.trim();
  return s ? s : null;
}

@Injectable()
export class CatalogService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly media: MediaService,
    private readonly embedder: ProductEmbedder,
  ) {}

  /* --------------------------------- reads --------------------------------- */

  async list(q: ProductListQuery): Promise<ProductPage> {
    const ws = this.tenant.workspaceId;
    const offset = decodeCursor(q.cursor, isOffsetCursor)?.o ?? 0;

    return this.tenant.run(async (tx) => {
      const pv = productVariants;
      const agg = tx
        .select({
          productId: pv.productId,
          variantCount: sql<number>`count(*)::int`.as("variant_count"),
          minPrice: sql<number>`min(${pv.priceMinor})`.as("min_price"),
          maxPrice: sql<number>`max(${pv.priceMinor})`.as("max_price"),
          totalStock: sql<number>`coalesce(sum(case when ${pv.trackStock} then greatest(${pv.stockQty}, 0) else 0 end), 0)::int`.as("total_stock"),
          untrackedCount: sql<number>`(count(*) filter (where not ${pv.trackStock}))::int`.as("untracked_count"),
          lowCount: sql<number>`(count(*) filter (where ${pv.trackStock} and ${pv.stockQty} <= ${LOW_STOCK_THRESHOLD}))::int`.as("low_count"),
        })
        .from(pv)
        .where(and(eq(pv.workspaceId, ws), isNull(pv.deletedAt)))
        .groupBy(pv.productId)
        .as("agg");

      const minPrice = sql<number>`coalesce(${agg.minPrice}, 0)`.mapWith(Number);
      const maxPrice = sql<number>`coalesce(${agg.maxPrice}, 0)`.mapWith(Number);
      const totalStock = sql<number>`coalesce(${agg.totalStock}, 0)`.mapWith(Number);
      const outExpr = sql`(coalesce(${agg.untrackedCount}, 0) = 0 and coalesce(${agg.totalStock}, 0) = 0)`;
      const lowExpr = sql`(not ${outExpr} and coalesce(${agg.lowCount}, 0) > 0)`;

      const where: SQL[] = [eq(products.workspaceId, ws), isNull(products.deletedAt)];
      if (q.status) where.push(eq(products.status, q.status));
      if (q.category) where.push(eq(products.category, q.category));
      if (q.stock === "out") where.push(outExpr);
      else if (q.stock === "low") where.push(lowExpr);
      else if (q.stock === "in_stock") where.push(sql`not ${outExpr}`);
      if (q.q) {
        const pattern = `%${escapeLike(q.q)}%`;
        where.push(
          or(
            sql`${products.name} ilike ${pattern}`,
            sql`${products.category} ilike ${pattern}`,
            sql`exists (select 1 from ${pv} where ${pv.productId} = ${products.id} and ${pv.deletedAt} is null and ${pv.sku} ilike ${pattern})`,
          )!,
        );
      }

      const orderBy: SQL[] = (() => {
        switch (q.sort) {
          case "name_asc":
            return [asc(products.name), asc(products.id)];
          case "price_asc":
            return [asc(minPrice), asc(products.id)];
          case "price_desc":
            return [desc(maxPrice), asc(products.id)];
          case "stock_asc":
            return [asc(totalStock), asc(products.id)];
          default:
            return [desc(products.updatedAt), desc(products.id)];
        }
      })();

      const rows = await tx
        .select({
          id: products.id,
          name: products.name,
          category: products.category,
          status: products.status,
          updatedAt: products.updatedAt,
          imageUrl: sql<string | null>`(select ${productImages.url} from ${productImages} where ${productImages.productId} = ${products.id} order by ${productImages.position}, ${productImages.createdAt} limit 1)`,
          variantCount: sql<number>`coalesce(${agg.variantCount}, 0)`.mapWith(Number),
          minPrice,
          maxPrice,
          totalStock,
          lowStock: sql<boolean>`${lowExpr}`.mapWith(Boolean),
        })
        .from(products)
        .leftJoin(agg, eq(agg.productId, products.id))
        .where(and(...where))
        .orderBy(...orderBy)
        .limit(q.limit + 1)
        .offset(offset);

      const hasMore = rows.length > q.limit;
      const items: ProductListItem[] = rows.slice(0, q.limit).map((r) => ({
        id: r.id,
        name: r.name,
        category: r.category,
        status: r.status,
        imageUrl: r.imageUrl,
        variantCount: r.variantCount,
        minPriceMinor: r.minPrice,
        maxPriceMinor: r.maxPrice,
        totalStock: r.totalStock,
        lowStock: r.lowStock,
        updatedAt: r.updatedAt.toISOString(),
      }));
      return { items, nextCursor: hasMore ? encodeCursor({ o: offset + q.limit }) : null };
    });
  }

  async categories(): Promise<CategoriesResponse> {
    const ws = this.tenant.workspaceId;
    const rows = await this.tenant.run((tx) =>
      tx
        .select({ name: sql<string>`${products.category}`, productCount: sql<number>`count(*)::int`.mapWith(Number) })
        .from(products)
        .where(and(eq(products.workspaceId, ws), isNull(products.deletedAt), isNotNull(products.category)))
        .groupBy(products.category)
        .orderBy(desc(sql`count(*)`), asc(products.category)),
    );
    return { items: rows.filter((r) => r.name) };
  }

  get(productId: string): Promise<Product> {
    return this.tenant.run((tx) => this.load(tx, productId));
  }

  /** Loads a product DTO inside a tenant transaction (404 if missing or deleted). */
  async load(tx: Tx, productId: string, opts: { lock?: boolean } = {}): Promise<Product> {
    const { product, variants, images } = await this.loadRows(tx, productId, opts);
    return productDto(product, variants, images);
  }

  private async loadRows(tx: Tx, productId: string, opts: { lock?: boolean } = {}) {
    const ws = this.tenant.workspaceId;
    const base = tx
      .select()
      .from(products)
      .where(and(eq(products.workspaceId, ws), eq(products.id, productId), isNull(products.deletedAt)))
      .limit(1);
    const [product] = opts.lock ? await base.for("update") : await base;
    if (!product) throw AppError.notFound("Product", productId);
    const variants = await tx
      .select()
      .from(productVariants)
      .where(and(eq(productVariants.workspaceId, ws), eq(productVariants.productId, productId), isNull(productVariants.deletedAt)))
      .orderBy(asc(productVariants.position), asc(productVariants.createdAt));
    const images = await tx
      .select()
      .from(productImages)
      .where(and(eq(productImages.workspaceId, ws), eq(productImages.productId, productId)))
      .orderBy(asc(productImages.position), asc(productImages.createdAt));
    return { product, variants, images };
  }

  /* -------------------------------- products ------------------------------- */

  async create(body: CreateProductBody): Promise<Product> {
    const ws = this.tenant.workspaceId;
    const optionNames = body.optionNames.map((n) => n.trim());
    const errors = { ...validateOptionNames(optionNames), ...validateVariantSet(optionNames, body.variants) };
    if (Object.keys(errors).length) throw AppError.validation(errors);

    const product = await this.guardSku(() =>
      this.tenant.run(async (tx) => {
        await this.assertSkusFree(
          tx,
          body.variants.map((v) => normalizeSku(v.sku)),
          null,
        );
        const [p] = await tx
          .insert(products)
          .values({
            workspaceId: ws,
            name: body.name.trim(),
            description: emptyToNull(body.description),
            category: emptyToNull(body.category),
            status: body.status,
            tags: cleanTags(body.tags),
            optionNames,
          })
          .returning();
        if (!p) throw new Error("product insert failed");

        await tx.insert(productVariants).values(
          body.variants.map((v, i) => ({
            workspaceId: ws,
            productId: p.id,
            sku: normalizeSku(v.sku),
            title: v.title?.trim() || variantTitle(optionNames, v.options),
            options: this.cleanOptions(optionNames, v.options),
            priceMinor: v.priceMinor,
            compareAtPriceMinor: v.compareAtPriceMinor ?? null,
            stockQty: v.stockQty,
            trackStock: v.trackStock,
            isDefault: i === 0,
            position: i,
          })),
        );

        if (body.imageMediaIds.length) await this.syncMediaImages(tx, p.id, body.imageMediaIds);

        await writeAudit(tx, this.tenant, {
          action: "product.created",
          targetType: "product",
          targetId: p.id,
          diff: { name: p.name, variants: body.variants.length },
        });
        return this.load(tx, p.id);
      }),
    );
    await this.embedder.productChanged(ws, product.id);
    return product;
  }

  async update(productId: string, patch: ProductPatch): Promise<Product> {
    const ws = this.tenant.workspaceId;
    const result = await this.guardSku(() =>
      this.tenant.run(async (tx) => {
        const { product, variants: existing } = await this.loadRows(tx, productId, { lock: true });
        const optionNames = (patch.optionNames ?? product.optionNames).map((n) => n.trim());
        const nameErrors = validateOptionNames(optionNames);
        if (Object.keys(nameErrors).length) throw AppError.validation(nameErrors);

        const byId = new Map(existing.map((v) => [v.id, v]));
        const removeIds = new Set(patch.removeVariantIds ?? []);
        for (const id of removeIds) {
          if (!byId.has(id)) throw AppError.validation({ removeVariantIds: ["unknown_variant"] });
        }

        // Final ordered variant set: variants sent in the body (in body order), then untouched existing ones.
        type Planned = { input: VariantInput | null; keys: Set<string>; row: VariantRow | null };
        const planned: Planned[] = [];
        const mentioned = new Set<string>();
        (patch.variants ?? []).forEach((input, i) => {
          if (input.id) {
            const row = byId.get(input.id);
            if (!row) throw AppError.validation({ [`variants.${i}.id`]: ["unknown_variant"] });
            if (removeIds.has(input.id)) throw AppError.validation({ [`variants.${i}.id`]: ["variant_is_being_removed"] });
            mentioned.add(input.id);
            planned.push({ input, keys: patch.variantKeys?.[i] ?? new Set(Object.keys(input)), row });
          } else {
            planned.push({ input, keys: patch.variantKeys?.[i] ?? new Set(Object.keys(input)), row: null });
          }
        });
        for (const row of existing) {
          if (!mentioned.has(row.id) && !removeIds.has(row.id)) planned.push({ input: null, keys: new Set(), row });
        }

        const merged = planned.map((p) => ({
          sku: p.input && p.keys.has("sku") ? normalizeSku(p.input.sku) : (p.row?.sku ?? normalizeSku(p.input?.sku)),
          options: p.input && (p.keys.has("options") || !p.row) ? p.input.options : (p.row?.options ?? {}),
        }));
        const setErrors = validateVariantSet(optionNames, merged);
        if (Object.keys(setErrors).length) throw AppError.validation(setErrors);

        await this.assertSkusFree(
          tx,
          merged.map((m) => m.sku),
          productId,
          [...removeIds],
        );

        // Product fields
        const productSet: Partial<typeof products.$inferInsert> = {};
        if (patch.name !== undefined) productSet.name = patch.name.trim();
        if (patch.description !== undefined) productSet.description = emptyToNull(patch.description);
        if (patch.category !== undefined) productSet.category = emptyToNull(patch.category);
        if (patch.status !== undefined) productSet.status = patch.status;
        if (patch.tags !== undefined) productSet.tags = cleanTags(patch.tags);
        if (patch.optionNames !== undefined) productSet.optionNames = optionNames;
        productSet.updatedAt = new Date();
        await tx.update(products).set(productSet).where(and(eq(products.workspaceId, ws), eq(products.id, productId)));

        if (removeIds.size) {
          await tx
            .update(productVariants)
            .set({ deletedAt: new Date(), isDefault: false })
            .where(and(eq(productVariants.workspaceId, ws), eq(productVariants.productId, productId), inArray(productVariants.id, [...removeIds])));
        }

        // Clear SKUs that move between variants first so the partial unique index never sees a transient duplicate.
        const finalSkuById = new Map<string, string | null>();
        planned.forEach((p, i) => p.row && finalSkuById.set(p.row.id, merged[i]!.sku));
        const changingSku = [...finalSkuById].filter(([id, sku]) => byId.get(id)?.sku !== sku).map(([id]) => id);
        if (changingSku.length) {
          await tx
            .update(productVariants)
            .set({ sku: null })
            .where(and(eq(productVariants.workspaceId, ws), inArray(productVariants.id, changingSku)));
        }

        for (const [i, p] of planned.entries()) {
          const m = merged[i]!;
          let title: string;
          if (p.input && p.keys.has("title") && p.input.title?.trim()) title = p.input.title.trim();
          else if (p.row && !(p.input && p.keys.has("options")) && patch.optionNames === undefined) title = p.row.title;
          else title = variantTitle(optionNames, m.options);
          if (p.row) {
            const set: Partial<typeof productVariants.$inferInsert> = {
              sku: m.sku,
              options: this.cleanOptions(optionNames, m.options),
              title,
              position: i,
              isDefault: i === 0,
              updatedAt: new Date(),
            };
            if (p.input) {
              if (p.keys.has("priceMinor")) set.priceMinor = p.input.priceMinor;
              if (p.keys.has("compareAtPriceMinor")) set.compareAtPriceMinor = p.input.compareAtPriceMinor ?? null;
              if (p.keys.has("trackStock")) set.trackStock = p.input.trackStock;
              // Stock of existing variants changes only via POST .../stock and orders (prevents lost updates).
            }
            await tx.update(productVariants).set(set).where(and(eq(productVariants.workspaceId, ws), eq(productVariants.id, p.row.id)));
          } else if (p.input) {
            await tx.insert(productVariants).values({
              workspaceId: ws,
              productId,
              sku: m.sku,
              title,
              options: this.cleanOptions(optionNames, m.options),
              priceMinor: p.input.priceMinor,
              compareAtPriceMinor: p.input.compareAtPriceMinor ?? null,
              stockQty: p.input.stockQty,
              trackStock: p.input.trackStock,
              isDefault: i === 0,
              position: i,
            });
          }
        }

        if (patch.imageMediaIds !== undefined) await this.syncMediaImages(tx, productId, patch.imageMediaIds);

        await writeAudit(tx, this.tenant, {
          action: "product.updated",
          targetType: "product",
          targetId: productId,
          diff: {
            fields: Object.keys(productSet).filter((k) => k !== "updatedAt"),
            variantsUpserted: patch.variants?.length ?? 0,
            variantsRemoved: removeIds.size,
          },
        });
        return this.load(tx, productId);
      }),
    );
    await this.embedder.productChanged(ws, productId);
    return result;
  }

  async remove(productId: string): Promise<{ ok: true }> {
    const ws = this.tenant.workspaceId;
    await this.tenant.run(async (tx) => {
      const now = new Date();
      const [p] = await tx
        .update(products)
        .set({ deletedAt: now, status: "archived" })
        .where(and(eq(products.workspaceId, ws), eq(products.id, productId), isNull(products.deletedAt)))
        .returning({ id: products.id, name: products.name });
      if (!p) throw AppError.notFound("Product", productId);
      await tx
        .update(productVariants)
        .set({ deletedAt: now })
        .where(and(eq(productVariants.workspaceId, ws), eq(productVariants.productId, productId), isNull(productVariants.deletedAt)));
      await writeAudit(tx, this.tenant, { action: "product.deleted", targetType: "product", targetId: productId, diff: { name: p.name } });
    });
    await this.embedder.productDeleted(ws, productId);
    return { ok: true };
  }

  /* -------------------------------- variants ------------------------------- */

  async createVariant(productId: string, body: CreateVariantBody): Promise<Product> {
    const ws = this.tenant.workspaceId;
    const result = await this.guardSku(() =>
      this.tenant.run(async (tx) => {
        const { product, variants } = await this.loadRows(tx, productId, { lock: true });
        const all = [...variants.map((v) => ({ sku: v.sku, options: v.options })), { sku: normalizeSku(body.sku), options: body.options }];
        const errors = validateVariantSet(product.optionNames, all);
        if (Object.keys(errors).length) throw AppError.validation(errors);
        await this.assertSkusFree(tx, [normalizeSku(body.sku)], productId);
        const position = variants.length ? Math.max(...variants.map((v) => v.position)) + 1 : 0;
        const [row] = await tx
          .insert(productVariants)
          .values({
            workspaceId: ws,
            productId,
            sku: normalizeSku(body.sku),
            title: body.title?.trim() || variantTitle(product.optionNames, body.options),
            options: this.cleanOptions(product.optionNames, body.options),
            priceMinor: body.priceMinor,
            compareAtPriceMinor: body.compareAtPriceMinor ?? null,
            stockQty: body.stockQty,
            trackStock: body.trackStock,
            isDefault: variants.length === 0,
            position,
          })
          .returning({ id: productVariants.id });
        await this.touch(tx, productId);
        await writeAudit(tx, this.tenant, { action: "product.variant_created", targetType: "product", targetId: productId, diff: { variantId: row?.id } });
        return this.load(tx, productId);
      }),
    );
    await this.embedder.productChanged(ws, productId);
    return result;
  }

  async updateVariant(productId: string, variantId: string, body: Partial<UpdateVariantBody>): Promise<Product> {
    const ws = this.tenant.workspaceId;
    const result = await this.guardSku(() =>
      this.tenant.run(async (tx) => {
        const { product, variants } = await this.loadRows(tx, productId, { lock: true });
        const target = variants.find((v) => v.id === variantId);
        if (!target) throw AppError.notFound("Variant", variantId);
        const nextSku = body.sku !== undefined ? normalizeSku(body.sku) : target.sku;
        const nextOptions = body.options ?? target.options;
        const all = variants.map((v) => (v.id === variantId ? { sku: nextSku, options: nextOptions } : { sku: v.sku, options: v.options }));
        const errors = validateVariantSet(product.optionNames, all);
        if (Object.keys(errors).length) throw AppError.validation(errors);
        if (nextSku !== target.sku) await this.assertSkusFree(tx, [nextSku], productId);

        const set: Partial<typeof productVariants.$inferInsert> = { updatedAt: new Date() };
        if (body.sku !== undefined) set.sku = nextSku;
        if (body.options !== undefined) set.options = this.cleanOptions(product.optionNames, nextOptions);
        if (body.title !== undefined || body.options !== undefined) set.title = body.title?.trim() || variantTitle(product.optionNames, nextOptions);
        if (body.priceMinor !== undefined) set.priceMinor = body.priceMinor;
        if (body.compareAtPriceMinor !== undefined) set.compareAtPriceMinor = body.compareAtPriceMinor ?? null;
        if (body.stockQty !== undefined) set.stockQty = body.stockQty;
        if (body.trackStock !== undefined) set.trackStock = body.trackStock;
        await tx.update(productVariants).set(set).where(and(eq(productVariants.workspaceId, ws), eq(productVariants.id, variantId)));
        await this.touch(tx, productId);
        await writeAudit(tx, this.tenant, {
          action: "product.variant_updated",
          targetType: "product",
          targetId: productId,
          diff: { variantId, fields: Object.keys(set).filter((k) => k !== "updatedAt") },
        });
        return this.load(tx, productId);
      }),
    );
    await this.embedder.productChanged(ws, productId);
    return result;
  }

  async deleteVariant(productId: string, variantId: string): Promise<Product> {
    const ws = this.tenant.workspaceId;
    const result = await this.tenant.run(async (tx) => {
      const { variants } = await this.loadRows(tx, productId, { lock: true });
      const target = variants.find((v) => v.id === variantId);
      if (!target) throw AppError.notFound("Variant", variantId);
      if (variants.length <= 1) throw new AppError("CONFLICT", "A product needs at least one variant", { details: { reason: "LAST_VARIANT" } });
      await tx
        .update(productVariants)
        .set({ deletedAt: new Date(), isDefault: false })
        .where(and(eq(productVariants.workspaceId, ws), eq(productVariants.id, variantId)));
      const remaining = variants.filter((v) => v.id !== variantId);
      for (const [i, v] of remaining.entries()) {
        if (v.position !== i || v.isDefault !== (i === 0)) {
          await tx.update(productVariants).set({ position: i, isDefault: i === 0 }).where(and(eq(productVariants.workspaceId, ws), eq(productVariants.id, v.id)));
        }
      }
      await this.touch(tx, productId);
      await writeAudit(tx, this.tenant, { action: "product.variant_deleted", targetType: "product", targetId: productId, diff: { variantId, sku: target.sku } });
      return this.load(tx, productId);
    });
    await this.embedder.productChanged(ws, productId);
    return result;
  }

  /** Set or adjust stock atomically (never below zero). Any member may adjust stock. */
  async adjustStock(productId: string, variantId: string, body: AdjustStockBody): Promise<ProductVariant> {
    const ws = this.tenant.workspaceId;
    return this.tenant.run(async (tx) => {
      const [current] = await tx
        .select({ stockQty: productVariants.stockQty })
        .from(productVariants)
        .innerJoin(products, eq(products.id, productVariants.productId))
        .where(
          and(
            eq(productVariants.workspaceId, ws),
            eq(productVariants.id, variantId),
            eq(productVariants.productId, productId),
            isNull(productVariants.deletedAt),
            isNull(products.deletedAt),
          ),
        )
        .limit(1)
        .for("update");
      if (!current) throw AppError.notFound("Variant", variantId);

      const next = body.mode === "set" ? body.quantity : current.stockQty + body.delta;
      if (next < 0) {
        throw new AppError("INSUFFICIENT_STOCK", "Stock cannot go below zero", {
          details: { items: [{ variantId, requested: body.mode === "adjust" ? -body.delta : 0, available: current.stockQty }] },
        });
      }
      const [row] = await tx
        .update(productVariants)
        .set({ stockQty: next, updatedAt: new Date() })
        .where(and(eq(productVariants.workspaceId, ws), eq(productVariants.id, variantId)))
        .returning();
      if (!row) throw AppError.notFound("Variant", variantId);
      await this.touch(tx, productId);
      await writeAudit(tx, this.tenant, {
        action: "product.stock_adjusted",
        targetType: "product_variant",
        targetId: variantId,
        diff: { productId, from: current.stockQty, to: next, mode: body.mode },
      });
      return variantDto(row);
    });
  }

  /* --------------------------------- images -------------------------------- */

  async addImage(productId: string, body: AddProductImageBody): Promise<Product> {
    const ws = this.tenant.workspaceId;
    return this.tenant.run(async (tx) => {
      const { variants, images } = await this.loadRows(tx, productId, { lock: true });
      if (images.length >= MAX_IMAGES) throw AppError.validation({ mediaAssetId: ["too_many_images"] });
      if (body.variantId && !variants.some((v) => v.id === body.variantId)) throw AppError.validation({ variantId: ["unknown_variant"] });
      if (images.some((i) => i.mediaAssetId === body.mediaAssetId)) return this.load(tx, productId);
      const [asset] = await this.readyImageAssets(tx, [body.mediaAssetId]);
      if (!asset) throw AppError.validation({ mediaAssetId: ["media_not_ready"] });
      const position = images.length ? Math.max(...images.map((i) => i.position)) + 1 : 0;
      await tx.insert(productImages).values({
        workspaceId: ws,
        productId,
        variantId: body.variantId ?? null,
        mediaAssetId: asset.id,
        url: asset.url,
        position,
      });
      await this.touch(tx, productId);
      return this.load(tx, productId);
    });
  }

  async deleteImage(productId: string, imageId: string): Promise<Product> {
    const ws = this.tenant.workspaceId;
    return this.tenant.run(async (tx) => {
      await this.loadRows(tx, productId, { lock: true });
      const [deleted] = await tx
        .delete(productImages)
        .where(and(eq(productImages.workspaceId, ws), eq(productImages.productId, productId), eq(productImages.id, imageId)))
        .returning({ id: productImages.id });
      if (!deleted) throw AppError.notFound("Image", imageId);
      await this.renumberImages(tx, productId);
      await this.touch(tx, productId);
      return this.load(tx, productId);
    });
  }

  async reorderImages(productId: string, body: ReorderImagesBody): Promise<Product> {
    const ws = this.tenant.workspaceId;
    return this.tenant.run(async (tx) => {
      const { images } = await this.loadRows(tx, productId, { lock: true });
      const known = new Set(images.map((i) => i.id));
      if (body.imageIds.some((id) => !known.has(id)) || new Set(body.imageIds).size !== body.imageIds.length) {
        throw AppError.validation({ imageIds: ["unknown_or_duplicate_image"] });
      }
      const order = [...body.imageIds, ...images.map((i) => i.id).filter((id) => !body.imageIds.includes(id))];
      for (const [i, id] of order.entries()) {
        await tx.update(productImages).set({ position: i }).where(and(eq(productImages.workspaceId, ws), eq(productImages.id, id)));
      }
      await this.touch(tx, productId);
      return this.load(tx, productId);
    });
  }

  /* -------------------------------- helpers -------------------------------- */

  /** Keeps only option values for known option names, trimmed. */
  private cleanOptions(optionNames: readonly string[], options: Record<string, string>): Record<string, string> {
    const out: Record<string, string> = {};
    for (const n of optionNames) {
      const v = options[n]?.trim();
      if (v) out[n] = v;
    }
    return out;
  }

  private async touch(tx: Tx, productId: string): Promise<void> {
    await tx
      .update(products)
      .set({ updatedAt: new Date() })
      .where(and(eq(products.workspaceId, this.tenant.workspaceId), eq(products.id, productId)));
  }

  /** CONFLICT if any SKU is used by a live variant of another product (or by a variant not being kept). */
  async assertSkusFree(tx: Tx, skus: Array<string | null>, productId: string | null, ignoreVariantIds: string[] = []): Promise<void> {
    const wanted = [...new Set(skus.filter((s): s is string => Boolean(s)))];
    if (!wanted.length) return;
    const conds: SQL[] = [eq(productVariants.workspaceId, this.tenant.workspaceId), isNull(productVariants.deletedAt), inArray(productVariants.sku, wanted)];
    if (productId) conds.push(ne(productVariants.productId, productId));
    const taken = await tx.select({ sku: productVariants.sku, id: productVariants.id }).from(productVariants).where(and(...conds));
    const conflicts = taken.filter((t) => !ignoreVariantIds.includes(t.id)).map((t) => t.sku);
    if (conflicts.length) throw AppError.conflict("SKU already in use", { reason: "SKU_TAKEN", skus: conflicts });
  }

  /** Maps a race on the SKU unique index to the same CONFLICT as the pre-check. */
  private async guardSku<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (isUniqueViolation(err, "variants_ws_sku_uq")) throw AppError.conflict("SKU already in use", { reason: "SKU_TAKEN" });
      throw err;
    }
  }

  private async readyImageAssets(tx: Tx, ids: string[]): Promise<Array<{ id: string; url: string }>> {
    if (!ids.length) return [];
    const rows = await tx
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.workspaceId, this.tenant.workspaceId), inArray(mediaAssets.id, ids), eq(mediaAssets.status, "ready"), eq(mediaAssets.kind, "image")));
    const out: Array<{ id: string; url: string }> = [];
    for (const r of rows) {
      const url = await this.media.urlFor(r);
      if (url) out.push({ id: r.id, url });
    }
    return ids.map((id) => out.find((o) => o.id === id)).filter((o): o is { id: string; url: string } => Boolean(o));
  }

  /**
   * Makes the media-backed images of a product exactly `mediaIds` (in that order). Images without a media asset
   * (external URLs from CSV import) are kept after them.
   */
  private async syncMediaImages(tx: Tx, productId: string, mediaIds: string[]): Promise<void> {
    const ws = this.tenant.workspaceId;
    const unique = [...new Set(mediaIds)];
    if (unique.length > MAX_IMAGES) throw AppError.validation({ imageMediaIds: ["too_many_images"] });
    const assets = await this.readyImageAssets(tx, unique);
    if (assets.length !== unique.length) {
      const missing = unique.filter((id) => !assets.some((a) => a.id === id));
      throw AppError.validation({ imageMediaIds: ["media_not_ready"] }, `Media not ready: ${missing.join(", ")}`);
    }
    const current = await tx
      .select()
      .from(productImages)
      .where(and(eq(productImages.workspaceId, ws), eq(productImages.productId, productId)))
      .orderBy(asc(productImages.position));
    const toDelete = current.filter((c) => c.mediaAssetId && !unique.includes(c.mediaAssetId)).map((c) => c.id);
    if (toDelete.length) await tx.delete(productImages).where(and(eq(productImages.workspaceId, ws), inArray(productImages.id, toDelete)));

    const external = current.filter((c) => !c.mediaAssetId);
    let position = 0;
    for (const asset of assets) {
      const existing = current.find((c) => c.mediaAssetId === asset.id);
      if (existing) {
        await tx.update(productImages).set({ position }).where(and(eq(productImages.workspaceId, ws), eq(productImages.id, existing.id)));
      } else {
        await tx.insert(productImages).values({ workspaceId: ws, productId, mediaAssetId: asset.id, url: asset.url, position });
      }
      position++;
    }
    for (const img of external) {
      await tx.update(productImages).set({ position }).where(and(eq(productImages.workspaceId, ws), eq(productImages.id, img.id)));
      position++;
    }
  }

  private async renumberImages(tx: Tx, productId: string): Promise<void> {
    const ws = this.tenant.workspaceId;
    const rows = await tx
      .select({ id: productImages.id, position: productImages.position })
      .from(productImages)
      .where(and(eq(productImages.workspaceId, ws), eq(productImages.productId, productId)))
      .orderBy(asc(productImages.position), asc(productImages.createdAt));
    for (const [i, r] of rows.entries()) {
      if (r.position !== i) await tx.update(productImages).set({ position: i }).where(and(eq(productImages.workspaceId, ws), eq(productImages.id, r.id)));
    }
  }
}
