import { Injectable } from "@nestjs/common";
import type { CsvImportResult, CsvImportRowError } from "@ecom/contracts";
import { and, asc, eq, inArray, isNull, productImages, products, productVariants, sql, type Tx } from "@ecom/db";
import { TenantContext } from "../../tenancy/tenant-context.js";
import { writeAudit } from "./commerce-shared.js";
import { parseProductCsv, type ParsedRow } from "./csv-import.js";
import { ProductEmbedder } from "./product-embed.js";
import { optionsKey, variantTitle } from "./product-rules.js";

const MAX_IMAGES = 10;

/** Thrown inside the transaction to roll back a dry run while keeping the computed report. */
class DryRunRollback extends Error {
  constructor(readonly result: CsvImportResult) {
    super("dry run");
  }
}

interface Counters {
  productsCreated: number;
  productsUpdated: number;
  variantsCreated: number;
  variantsUpdated: number;
}

type VariantRow = typeof productVariants.$inferSelect;

/**
 * CSV import: rows sharing a product name become variants of one product. Matching order per row:
 * SKU (exact, any product) → existing product by name → option combination inside that product → new variant.
 * Valid rows are applied even when other rows have errors; invalid rows are reported and skipped.
 * `dryRun` runs the exact same code inside a transaction that is rolled back.
 */
@Injectable()
export class CsvImportService {
  constructor(
    private readonly tenant: TenantContext,
    private readonly embedder: ProductEmbedder,
  ) {}

  async import(text: string, dryRun: boolean): Promise<CsvImportResult> {
    const ws = this.tenant.workspaceId;
    const parsed = parseProductCsv(text);
    const touched = new Set<string>();

    const run = async (tx: Tx): Promise<CsvImportResult> => {
      const errors: CsvImportRowError[] = [...parsed.errors];
      const skippedRows = new Set(parsed.invalidRows);
      const counters: Counters = { productsCreated: 0, productsUpdated: 0, variantsCreated: 0, variantsUpdated: 0 };

      const groups = new Map<string, ParsedRow[]>();
      for (const r of parsed.rows) {
        const g = groups.get(r.groupKey);
        if (g) g.push(r);
        else groups.set(r.groupKey, [r]);
      }

      // Existing live variants by SKU.
      const skus = parsed.rows.map((r) => r.sku).filter((s): s is string => Boolean(s));
      const skuRows = skus.length
        ? await tx
            .select({ id: productVariants.id, sku: productVariants.sku, productId: productVariants.productId })
            .from(productVariants)
            .innerJoin(products, eq(products.id, productVariants.productId))
            .where(
              and(
                eq(productVariants.workspaceId, ws),
                inArray(productVariants.sku, [...new Set(skus)]),
                isNull(productVariants.deletedAt),
                isNull(products.deletedAt),
              ),
            )
        : [];
      const skuToProduct = new Map(skuRows.map((r) => [r.sku!, r.productId]));

      // Existing live products by normalized name.
      const keys = [...groups.keys()];
      const nameExpr = sql<string>`lower(regexp_replace(btrim(${products.name}), '\\s+', ' ', 'g'))`;
      const byName = new Map<string, string>();
      for (let i = 0; i < keys.length; i += 500) {
        const chunk = keys.slice(i, i + 500);
        const rows = await tx
          .select({ id: products.id, key: nameExpr })
          .from(products)
          .where(and(eq(products.workspaceId, ws), isNull(products.deletedAt), inArray(nameExpr, chunk)))
          .orderBy(asc(products.createdAt));
        for (const r of rows) if (!byName.has(r.key)) byName.set(r.key, r.id);
      }

      const fail = (r: ParsedRow, column: string | null, code: string, message: string) => {
        errors.push({ row: r.row, column, code, message });
        skippedRows.add(r.row);
      };

      for (const [key, rows] of groups) {
        // Resolve the target product: SKU match wins, then name.
        let productId: string | null = null;
        const kept: ParsedRow[] = [];
        for (const r of rows) {
          const owner = r.sku ? skuToProduct.get(r.sku) : undefined;
          if (owner) {
            if (productId && productId !== owner) {
              fail(r, "sku", "sku_belongs_to_other_product", `SKU "${r.sku}" belongs to a different product than the other rows of "${r.name}"`);
              continue;
            }
            productId = owner;
          }
          kept.push(r);
        }
        productId ??= byName.get(key) ?? null;
        if (!kept.length) continue;

        if (productId) {
          await this.applyToExisting(tx, productId, kept, counters, fail);
          touched.add(productId);
        } else {
          const id = await this.createFromRows(tx, kept, counters);
          touched.add(id);
        }
      }

      errors.sort((a, b) => a.row - b.row);
      const result: CsvImportResult = {
        dryRun,
        totalRows: parsed.totalRows,
        ...counters,
        skipped: skippedRows.size,
        errors: errors.slice(0, 1000),
      };

      if (dryRun) throw new DryRunRollback(result);
      await writeAudit(tx, this.tenant, {
        action: "product.imported",
        targetType: "workspace",
        targetId: ws,
        diff: { ...counters, skipped: result.skipped, totalRows: result.totalRows },
      });
      return result;
    };

    try {
      const result = await this.tenant.run(run);
      await this.embedder.productsChanged(ws, touched);
      return result;
    } catch (e) {
      if (e instanceof DryRunRollback) return e.result;
      throw e;
    }
  }

  private async createFromRows(tx: Tx, rows: ParsedRow[], c: Counters): Promise<string> {
    const ws = this.tenant.workspaceId;
    const first = rows[0]!;
    const optionNames = first.optionNames;
    const [p] = await tx
      .insert(products)
      .values({
        workspaceId: ws,
        name: first.name,
        description: rows.find((r) => r.description)?.description ?? null,
        category: rows.find((r) => r.category)?.category ?? null,
        status: rows.find((r) => r.status)?.status ?? "active",
        optionNames,
      })
      .returning({ id: products.id });
    if (!p) throw new Error("product insert failed");
    await tx.insert(productVariants).values(
      rows.map((r, i) => ({
        workspaceId: ws,
        productId: p.id,
        sku: r.sku,
        title: variantTitle(optionNames, r.options),
        options: r.options,
        priceMinor: r.priceMinor,
        compareAtPriceMinor: r.compareAtPriceMinor ?? null,
        stockQty: r.stock ?? 0,
        trackStock: true,
        isDefault: i === 0,
        position: i,
      })),
    );
    await this.addImages(tx, p.id, rows, []);
    c.productsCreated++;
    c.variantsCreated += rows.length;
    return p.id;
  }

  private async applyToExisting(
    tx: Tx,
    productId: string,
    rows: ParsedRow[],
    c: Counters,
    fail: (r: ParsedRow, column: string | null, code: string, message: string) => void,
  ): Promise<void> {
    const ws = this.tenant.workspaceId;
    const [product] = await tx
      .select()
      .from(products)
      .where(and(eq(products.workspaceId, ws), eq(products.id, productId)))
      .limit(1)
      .for("update");
    if (!product) return;
    const variants = await tx
      .select()
      .from(productVariants)
      .where(and(eq(productVariants.workspaceId, ws), eq(productVariants.productId, productId), isNull(productVariants.deletedAt)))
      .orderBy(asc(productVariants.position));

    // Option names must match the existing product (case-insensitive); rows are remapped to its spelling.
    const optionNames = product.optionNames;
    const sameNames = (names: string[]) =>
      names.length === optionNames.length && names.every((n) => optionNames.some((o) => o.toLowerCase() === n.toLowerCase()));

    const bySku = new Map(variants.filter((v) => v.sku).map((v) => [v.sku!, v]));
    const byCombo = new Map<string, VariantRow>(variants.map((v) => [optionsKey(optionNames, v.options), v]));
    let position = variants.length ? Math.max(...variants.map((v) => v.position)) + 1 : 0;
    let changedVariants = 0;
    const applied: ParsedRow[] = [];

    for (const r of rows) {
      if (!sameNames(r.optionNames)) {
        const expected = optionNames.length ? optionNames.join(", ") : "none";
        fail(r, "option1_name", "option_names_mismatch_existing", `"${product.name}" already exists with options: ${expected}`);
        continue;
      }
      const options: Record<string, string> = {};
      for (const n of optionNames) {
        const k = r.optionNames.find((x) => x.toLowerCase() === n.toLowerCase())!;
        options[n] = r.options[k]!;
      }
      const combo = optionsKey(optionNames, options);
      const target = (r.sku ? bySku.get(r.sku) : undefined) ?? byCombo.get(combo);

      if (target) {
        const holder = byCombo.get(combo);
        if (holder && holder.id !== target.id) {
          fail(r, "option1_value", "duplicate_combination", `Another variant of "${product.name}" already has these options`);
          continue;
        }
        const set: Partial<typeof productVariants.$inferInsert> = {
          priceMinor: r.priceMinor,
          options,
          title: optionNames.length ? variantTitle(optionNames, options) : target.title,
          updatedAt: new Date(),
        };
        if (r.compareAtPriceMinor !== undefined) set.compareAtPriceMinor = r.compareAtPriceMinor;
        if (r.stock !== undefined) set.stockQty = r.stock;
        if (r.sku && !target.sku) set.sku = r.sku;
        await tx.update(productVariants).set(set).where(and(eq(productVariants.workspaceId, ws), eq(productVariants.id, target.id)));
        byCombo.delete(optionsKey(optionNames, target.options));
        byCombo.set(combo, target);
        c.variantsUpdated++;
      } else {
        if (optionNames.length === 0) {
          fail(r, "option1_name", "options_required_for_multiple_variants", `"${product.name}" has no options; add options (e.g. size) to create more variants`);
          continue;
        }
        const [row] = await tx
          .insert(productVariants)
          .values({
            workspaceId: ws,
            productId,
            sku: r.sku,
            title: variantTitle(optionNames, options),
            options,
            priceMinor: r.priceMinor,
            compareAtPriceMinor: r.compareAtPriceMinor ?? null,
            stockQty: r.stock ?? 0,
            trackStock: true,
            isDefault: variants.length === 0 && position === 0,
            position: position++,
          })
          .returning();
        if (row) {
          byCombo.set(combo, row);
          if (row.sku) bySku.set(row.sku, row);
        }
        c.variantsCreated++;
      }
      changedVariants++;
      applied.push(r);
    }

    if (!applied.length) return;
    const set: Partial<typeof products.$inferInsert> = { updatedAt: new Date() };
    const description = applied.find((r) => r.description)?.description;
    const category = applied.find((r) => r.category)?.category;
    const status = applied.find((r) => r.status)?.status;
    if (description) set.description = description;
    if (category) set.category = category;
    if (status) set.status = status;
    await tx.update(products).set(set).where(and(eq(products.workspaceId, ws), eq(products.id, productId)));

    const existingImages = await tx
      .select({ url: productImages.url })
      .from(productImages)
      .where(and(eq(productImages.workspaceId, ws), eq(productImages.productId, productId)));
    await this.addImages(
      tx,
      productId,
      applied,
      existingImages.map((i) => i.url),
    );
    if (changedVariants) c.productsUpdated++;
  }

  private async addImages(tx: Tx, productId: string, rows: ParsedRow[], existingUrls: string[]): Promise<void> {
    const urls = [...new Set(rows.map((r) => r.imageUrl).filter((u): u is string => Boolean(u)))].filter((u) => !existingUrls.includes(u));
    const room = Math.max(0, MAX_IMAGES - existingUrls.length);
    const toAdd = urls.slice(0, room);
    if (!toAdd.length) return;
    await tx.insert(productImages).values(
      toAdd.map((url, i) => ({
        workspaceId: this.tenant.workspaceId,
        productId,
        url,
        position: existingUrls.length + i,
      })),
    );
  }
}
