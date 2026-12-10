import { Body, Controller, Delete, Get, Header, HttpCode, Patch, Post, Put, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  AddProductImageBody,
  AdjustStockBody,
  CreateProductBody,
  CreateVariantBody,
  CsvImportQuery,
  ProductImageParams,
  ProductListQuery,
  ProductParams,
  ReorderImagesBody,
  UpdateProductBody,
  UpdateVariantBody,
  VariantParams,
  type CategoriesResponse,
  type CsvImportResult,
  type OkResponse,
  type Product,
  type ProductPage,
  type ProductVariant,
} from "@ecom/contracts";
import { AppError } from "@ecom/shared";
import { Roles } from "../../common/decorators.js";
import { parseOrThrow, ZBody, ZParams, ZQuery } from "../../common/zod.js";
import { CatalogService } from "./catalog.service.js";
import { CsvImportService } from "./csv-import.service.js";
import { productCsvTemplate } from "./csv-import.js";
import { onlyProvided, rawKeys } from "./provided.js";

const CSV_TYPES = new Set(["text/csv", "application/csv", "text/plain", "application/vnd.ms-excel", "application/octet-stream", "text/comma-separated-values"]);

/** Products, variants, stock, images and CSV import. Paths/access mirror `endpoints` in @ecom/contracts. */
@Controller("products")
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly csv: CsvImportService,
  ) {}

  @Get()
  list(@ZQuery(ProductListQuery) q: ProductListQuery): Promise<ProductPage> {
    return this.catalog.list(q);
  }

  @Get("categories")
  categories(): Promise<CategoriesResponse> {
    return this.catalog.categories();
  }

  @Get("import/template")
  @Header("content-type", "text/csv; charset=utf-8")
  @Header("content-disposition", 'attachment; filename="products-template.csv"')
  template(): string {
    return productCsvTemplate();
  }

  @Post("import")
  @HttpCode(200)
  @Roles("owner", "admin")
  async importCsv(@ZQuery(CsvImportQuery) q: { dryRun: boolean }, @Req() req: FastifyRequest): Promise<CsvImportResult> {
    if (!req.isMultipart()) throw new AppError("UNSUPPORTED_MEDIA_TYPE", "Expected multipart/form-data with a CSV file in field \"file\"");
    const file = await req.file();
    if (!file) throw AppError.validation({ file: ["required"] });
    const type = file.mimetype.toLowerCase();
    if (!CSV_TYPES.has(type) && !file.filename.toLowerCase().endsWith(".csv")) {
      throw new AppError("UNSUPPORTED_MEDIA_TYPE", "Upload a .csv file");
    }
    let buf: Buffer;
    try {
      buf = await file.toBuffer();
    } catch (err) {
      if ((err as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") throw new AppError("PAYLOAD_TOO_LARGE", "CSV file is too large");
      throw err;
    }
    if (file.file.truncated) throw new AppError("PAYLOAD_TOO_LARGE", "CSV file is too large");
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    } catch {
      throw new AppError("UNSUPPORTED_MEDIA_TYPE", "CSV must be saved as UTF-8", { details: { reason: "NOT_UTF8" } });
    }
    // Optional multipart field dryRun=true (the query string takes precedence when set).
    const fieldDry = (file.fields["dryRun"] as { value?: unknown } | undefined)?.value;
    const dryRun = q.dryRun || fieldDry === "true" || fieldDry === "1";
    return this.csv.import(text, dryRun);
  }

  @Post()
  @Roles("owner", "admin")
  create(@ZBody(CreateProductBody) body: CreateProductBody): Promise<Product> {
    return this.catalog.create(body);
  }

  @Get(":productId")
  get(@ZParams(ProductParams) p: { productId: string }): Promise<Product> {
    return this.catalog.get(p.productId);
  }

  @Patch(":productId")
  @Roles("owner", "admin")
  update(@ZParams(ProductParams) p: { productId: string }, @Body() raw: unknown): Promise<Product> {
    const parsed = parseOrThrow(UpdateProductBody, raw, "body");
    const patch = onlyProvided(parsed, raw);
    const rawVariants = (raw as { variants?: unknown[] }).variants;
    const variantKeys = Array.isArray(rawVariants) ? rawVariants.map(rawKeys) : undefined;
    return this.catalog.update(p.productId, { ...patch, ...(variantKeys ? { variantKeys } : {}) });
  }

  @Delete(":productId")
  @Roles("owner", "admin")
  async remove(@ZParams(ProductParams) p: { productId: string }): Promise<OkResponse> {
    return this.catalog.remove(p.productId);
  }

  @Post(":productId/variants")
  @Roles("owner", "admin")
  createVariant(@ZParams(ProductParams) p: { productId: string }, @ZBody(CreateVariantBody) body: CreateVariantBody): Promise<Product> {
    return this.catalog.createVariant(p.productId, body);
  }

  @Patch(":productId/variants/:variantId")
  @Roles("owner", "admin")
  updateVariant(@ZParams(VariantParams) p: { productId: string; variantId: string }, @Body() raw: unknown): Promise<Product> {
    const parsed = parseOrThrow(UpdateVariantBody, raw, "body");
    return this.catalog.updateVariant(p.productId, p.variantId, onlyProvided(parsed, raw));
  }

  @Delete(":productId/variants/:variantId")
  @Roles("owner", "admin")
  deleteVariant(@ZParams(VariantParams) p: { productId: string; variantId: string }): Promise<Product> {
    return this.catalog.deleteVariant(p.productId, p.variantId);
  }

  @Post(":productId/variants/:variantId/stock")
  @HttpCode(200)
  adjustStock(@ZParams(VariantParams) p: { productId: string; variantId: string }, @ZBody(AdjustStockBody) body: AdjustStockBody): Promise<ProductVariant> {
    return this.catalog.adjustStock(p.productId, p.variantId, body);
  }

  @Post(":productId/images")
  @Roles("owner", "admin")
  addImage(@ZParams(ProductParams) p: { productId: string }, @ZBody(AddProductImageBody) body: AddProductImageBody): Promise<Product> {
    return this.catalog.addImage(p.productId, body);
  }

  @Put(":productId/images/order")
  @Roles("owner", "admin")
  reorderImages(@ZParams(ProductParams) p: { productId: string }, @ZBody(ReorderImagesBody) body: ReorderImagesBody): Promise<Product> {
    return this.catalog.reorderImages(p.productId, body);
  }

  @Delete(":productId/images/:imageId")
  @Roles("owner", "admin")
  deleteImage(@ZParams(ProductImageParams) p: { productId: string; imageId: string }): Promise<Product> {
    return this.catalog.deleteImage(p.productId, p.imageId);
  }
}
