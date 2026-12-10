import type { ProductCard } from "@ecom/contracts";
import { and, asc, eq, inArray, isNull, productImages, products, productVariants, sql, type Tx } from "@ecom/db";
import { toVectorLiteral } from "../embeddings.js";

type SQL = ReturnType<typeof sql>;

export interface ProductSearchParams {
  query: string;
  alternateQueries?: string[];
  category?: string | null;
  minPriceMinor?: number | null;
  maxPriceMinor?: number | null;
  inStockOnly?: boolean;
  limit?: number;
}

export interface VariantInfo {
  variantId: string;
  title: string;
  sku: string | null;
  options: Record<string, string>;
  priceMinor: number;
  compareAtPriceMinor: number | null;
  /** null when the seller does not track stock for this variant (always orderable). */
  stockQty: number | null;
  inStock: boolean;
}

export interface ProductInfo {
  productId: string;
  name: string;
  category: string | null;
  description: string | null;
  tags: string[];
  optionNames: string[];
  priceMinor: number;
  maxPriceMinor: number;
  compareAtPriceMinor: number | null;
  inStock: boolean;
  imageUrl: string | null;
  images: string[];
  variants: VariantInfo[];
}

const RRF_K = 60;

/** Products table has no embedding column in L1; the vector branch activates once it exists. */
let productVectorSupport: Promise<boolean> | null = null;
async function hasProductVectors(tx: Tx): Promise<boolean> {
  productVectorSupport ??= tx
    .execute(
      sql`select count(*)::int as n from information_schema.columns where table_name = 'products' and column_name in ('embedding', 'embedding_model')`,
    )
    .then((rows) => Number((rows as unknown as Array<{ n: number }>)[0]?.n ?? 0) === 2)
    .catch(() => false);
  return productVectorSupport;
}

function filterSql(workspaceId: string, p: ProductSearchParams): SQL {
  const parts: SQL[] = [sql`p.workspace_id = ${workspaceId}`, sql`p.deleted_at is null`, sql`p.status = 'active'`];
  if (p.category) parts.push(sql`p.category ilike ${`%${p.category.replace(/[%_]/g, "")}%`}`);
  const variantConds: SQL[] = [sql`v.product_id = p.id`, sql`v.workspace_id = ${workspaceId}`, sql`v.deleted_at is null`];
  if (p.minPriceMinor != null) variantConds.push(sql`v.price_minor >= ${p.minPriceMinor}`);
  if (p.maxPriceMinor != null) variantConds.push(sql`v.price_minor <= ${p.maxPriceMinor}`);
  if (p.inStockOnly) variantConds.push(sql`(not v.track_stock or v.stock_qty > 0)`);
  parts.push(sql`exists (select 1 from product_variants v where ${sql.join(variantConds, sql` and `)})`);
  return sql.join(parts, sql` and `);
}

const DOC_EXPR = sql`to_tsvector('simple', coalesce(p.name, '') || ' ' || coalesce(p.category, '') || ' ' || array_to_string(p.tags, ' ') || ' ' || coalesce(p.description, ''))`;

async function lexicalRanks(tx: Tx, workspaceId: string, q: string, p: ProductSearchParams): Promise<{ trgm: string[]; fts: string[] }> {
  const rows = (await tx.execute(sql`
    select p.id::text as id,
      greatest(similarity(p.name, ${q}), word_similarity(${q}, p.name)) as trgm,
      ts_rank(${DOC_EXPR}, websearch_to_tsquery('simple', ${q})) as fts
    from products p
    where ${filterSql(workspaceId, p)}
      and (
        greatest(similarity(p.name, ${q}), word_similarity(${q}, p.name)) > 0.2
        or ${DOC_EXPR} @@ websearch_to_tsquery('simple', ${q})
        or exists (select 1 from unnest(p.tags) t where lower(t) = lower(${q}))
      )
    limit 200
  `)) as unknown as Array<{ id: string; trgm: number; fts: number }>;
  const trgm = rows.filter((r) => Number(r.trgm) > 0.2).sort((a, b) => Number(b.trgm) - Number(a.trgm)).map((r) => r.id);
  const fts = rows.filter((r) => Number(r.fts) > 0).sort((a, b) => Number(b.fts) - Number(a.fts)).map((r) => r.id);
  return { trgm: trgm.slice(0, 50), fts: fts.slice(0, 50) };
}

async function vectorRanks(tx: Tx, workspaceId: string, embedding: number[], embeddingModel: string, p: ProductSearchParams): Promise<string[]> {
  const rows = (await tx.execute(sql`
    select p.id::text as id
    from products p
    where ${filterSql(workspaceId, p)} and p.embedding is not null and p.embedding_model = ${embeddingModel}
    order by p.embedding <=> ${toVectorLiteral(embedding)}::vector
    limit 50
  `)) as unknown as Array<{ id: string }>;
  return rows.map((r) => r.id);
}

/** Reciprocal rank fusion of several ranked id lists. */
export function rrf(lists: string[][], k = RRF_K): Array<{ id: string; score: number }> {
  const scores = new Map<string, number>();
  for (const list of lists) list.forEach((id, i) => scores.set(id, (scores.get(id) ?? 0) + 1 / (k + i + 1)));
  return [...scores.entries()].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score);
}

/**
 * Hybrid product search: filters + trigram (Banglish/typo tolerant names) + FTS (name, category, tags,
 * description) + vector similarity when product embeddings exist, fused with RRF.
 */
export async function searchProducts(
  tx: Tx,
  workspaceId: string,
  params: ProductSearchParams,
  queryEmbedding: { embedding: number[]; embeddingModel: string } | null,
): Promise<ProductInfo[]> {
  const limit = Math.min(Math.max(params.limit ?? 5, 1), 10);
  const queries = [params.query, ...(params.alternateQueries ?? [])].map((q) => q.trim()).filter(Boolean).slice(0, 4);

  let ids: string[];
  if (!queries.length) {
    const rows = (await tx.execute(sql`
      select p.id::text as id from products p where ${filterSql(workspaceId, params)} order by p.updated_at desc limit ${limit}
    `)) as unknown as Array<{ id: string }>;
    ids = rows.map((r) => r.id);
  } else {
    const lists: string[][] = [];
    for (const q of queries) {
      const { trgm, fts } = await lexicalRanks(tx, workspaceId, q, params);
      lists.push(trgm, fts);
    }
    if (queryEmbedding && (await hasProductVectors(tx))) {
      lists.push(await vectorRanks(tx, workspaceId, queryEmbedding.embedding, queryEmbedding.embeddingModel, params));
    }
    ids = rrf(lists)
      .slice(0, limit)
      .map((r) => r.id);
  }
  if (!ids.length) return [];
  const details = await loadProducts(tx, workspaceId, ids);
  const byId = new Map(details.map((d) => [d.productId, d]));
  return ids.map((id) => byId.get(id)).filter((d): d is ProductInfo => !!d);
}

/** Full product details (variants + images) for the given ids, workspace-scoped. */
export async function loadProducts(tx: Tx, workspaceId: string, ids: string[]): Promise<ProductInfo[]> {
  if (!ids.length) return [];
  const [prows, vrows, irows] = await Promise.all([
    tx
      .select()
      .from(products)
      .where(and(eq(products.workspaceId, workspaceId), inArray(products.id, ids), isNull(products.deletedAt))),
    tx
      .select()
      .from(productVariants)
      .where(and(eq(productVariants.workspaceId, workspaceId), inArray(productVariants.productId, ids), isNull(productVariants.deletedAt)))
      .orderBy(asc(productVariants.position)),
    tx
      .select({ productId: productImages.productId, url: productImages.url })
      .from(productImages)
      .where(and(eq(productImages.workspaceId, workspaceId), inArray(productImages.productId, ids)))
      .orderBy(asc(productImages.position)),
  ]);
  return prows.map((p) => {
    const variants: VariantInfo[] = vrows
      .filter((v) => v.productId === p.id)
      .map((v) => ({
        variantId: v.id,
        title: v.title,
        sku: v.sku,
        options: v.options ?? {},
        priceMinor: v.priceMinor,
        compareAtPriceMinor: v.compareAtPriceMinor && v.compareAtPriceMinor > v.priceMinor ? v.compareAtPriceMinor : null,
        stockQty: v.trackStock ? v.stockQty : null,
        inStock: !v.trackStock || v.stockQty > 0,
      }));
    const prices = variants.map((v) => v.priceMinor);
    const inStockPrices = variants.filter((v) => v.inStock).map((v) => v.priceMinor);
    const minPrice = Math.min(...(inStockPrices.length ? inStockPrices : prices.length ? prices : [0]));
    const cheapest = variants.find((v) => v.priceMinor === minPrice);
    const images = irows.filter((i) => i.productId === p.id).map((i) => i.url);
    return {
      productId: p.id,
      name: p.name,
      category: p.category,
      description: p.description ? p.description.slice(0, 600) : null,
      tags: p.tags,
      optionNames: p.optionNames ?? [],
      priceMinor: minPrice,
      maxPriceMinor: Math.max(...(prices.length ? prices : [0])),
      compareAtPriceMinor: cheapest?.compareAtPriceMinor ?? null,
      inStock: variants.some((v) => v.inStock),
      imageUrl: images[0] ?? null,
      images: images.slice(0, 5),
      variants,
    };
  });
}

/** Compact view for the model (keeps the prompt small). */
export function compactProduct(p: ProductInfo, maxVariants = 8) {
  return {
    productId: p.productId,
    name: p.name,
    category: p.category,
    priceMinor: p.priceMinor,
    ...(p.maxPriceMinor !== p.priceMinor ? { maxPriceMinor: p.maxPriceMinor } : {}),
    ...(p.compareAtPriceMinor ? { compareAtPriceMinor: p.compareAtPriceMinor } : {}),
    inStock: p.inStock,
    optionNames: p.optionNames,
    variants: p.variants.slice(0, maxVariants).map((v) => ({
      variantId: v.variantId,
      title: v.title,
      priceMinor: v.priceMinor,
      stockQty: v.stockQty,
      inStock: v.inStock,
    })),
    ...(p.variants.length > maxVariants ? { moreVariants: p.variants.length - maxVariants } : {}),
    imageUrl: p.imageUrl,
  };
}

export function toProductCard(p: ProductInfo, variantId: string | null = null): ProductCard {
  const v = variantId ? p.variants.find((x) => x.variantId === variantId) : null;
  return {
    productId: p.productId,
    variantId: v?.variantId ?? null,
    title: p.name,
    subtitle: v ? v.title : p.category,
    priceMinor: v ? v.priceMinor : p.priceMinor,
    imageUrl: p.imageUrl,
    inStock: v ? v.inStock : p.inStock,
  };
}
