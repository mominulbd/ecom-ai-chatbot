"use client";

import type { ProductListItem, ProductListQuery, ProductStatus } from "@ecom/contracts";
import { Download, FileSpreadsheet, ImageOff, LayoutGrid, List, Package, PackagePlus, SearchX, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { CursorPagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useFormat, type Formatter } from "@/hooks/use-format";
import { useApiQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { stockLevel } from "./commerce-utils";
import { CsvImportDialog } from "./csv-import-dialog";
import { downloadCsvTemplate } from "./csv-template";
import { StockBadge } from "./stock-badge";

type View = "grid" | "table";
type StockFilter = NonNullable<ProductListQuery["stock"]>;
type Sort = NonNullable<ProductListQuery["sort"]>;
const VIEW_KEY = "ecom.products.view";
const PAGE_SIZE = 24;
const ALL = "__all";

function priceRange(p: ProductListItem, fmt: Formatter): string {
  return p.minPriceMinor === p.maxPriceMinor ? fmt.bdt(p.minPriceMinor) : `${fmt.bdt(p.minPriceMinor)} – ${fmt.bdt(p.maxPriceMinor)}`;
}

function Thumb({ url, name, className }: { url: string | null; name: string; className?: string }) {
  const [broken, setBroken] = React.useState(false);
  return (
    <div className={cn("relative flex items-center justify-center overflow-hidden bg-subtle text-fg-tertiary", className)}>
      {url && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- tenant images come from arbitrary CDNs (R2/CSV URLs)
        <img src={url} alt={name} loading="lazy" className="size-full object-cover" onError={() => setBroken(true)} />
      ) : (
        <ImageOff className="size-5" aria-hidden />
      )}
    </div>
  );
}

function StatusPill({ status }: { status: ProductStatus }) {
  const t = useTranslations("catalog.status");
  if (status === "active") return null;
  return (
    <Badge tone={status === "draft" ? "outline" : "neutral"} size="sm">
      {t(status)}
    </Badge>
  );
}

function ProductCard({ p, fmt }: { p: ProductListItem; fmt: Formatter }) {
  const t = useTranslations("catalog.list");
  return (
    <Link
      href={`/products/${p.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-xs transition-[box-shadow,border-color,transform] hover:-translate-y-0.5 hover:border-line-hover hover:shadow-md focus-visible:shadow-focus focus-visible:outline-none"
    >
      <div className="relative">
        <Thumb url={p.imageUrl} name={p.name} className="aspect-square w-full transition-transform duration-300 group-hover:scale-[1.02]" />
        <div className="absolute start-2 top-2 flex gap-1">
          <StatusPill status={p.status} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-fg">{p.name}</h3>
        </div>
        {p.category ? <p className="truncate text-xs text-fg-tertiary">{p.category}</p> : null}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div className="flex flex-col">
            <span className="tabular text-sm font-semibold text-fg">{priceRange(p, fmt)}</span>
            <span className="text-11 text-fg-tertiary">{t("variantCount", { count: fmt.number(p.variantCount) })}</span>
          </div>
          <StockBadge level={stockLevel(p)} quantity={p.totalStock} />
        </div>
      </div>
    </Link>
  );
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-xl border border-line bg-surface">
          <Skeleton shape="block" className="aspect-square w-full rounded-none" />
          <div className="flex flex-col gap-2 p-3.5">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="mt-2 h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProductsView() {
  const t = useTranslations("catalog.list");
  const fmt = useFormat();
  const router = useRouter();
  const { can } = useSession();
  const canManage = can("owner", "admin");

  const [view, setView] = React.useState<View>("grid");
  React.useEffect(() => {
    const saved = window.localStorage.getItem(VIEW_KEY);
    if (saved === "grid" || saved === "table") setView(saved);
  }, []);
  const changeView = (v: View) => {
    setView(v);
    window.localStorage.setItem(VIEW_KEY, v);
  };

  const [q, setQ] = React.useState("");
  const [status, setStatus] = React.useState<ProductStatus | "all">("all");
  const [stock, setStock] = React.useState<StockFilter | "all">("all");
  const [category, setCategory] = React.useState<string>(ALL);
  const [sort, setSort] = React.useState<Sort>("updated_desc");
  const [cursors, setCursors] = React.useState<Array<string | undefined>>([undefined]);
  const [importOpen, setImportOpen] = React.useState(false);
  const cursor = cursors[cursors.length - 1];

  const resetPaging = () => setCursors([undefined]);
  const filtersActive = Boolean(q) || status !== "all" || stock !== "all" || category !== ALL;

  const query: ProductListQuery = {
    limit: PAGE_SIZE,
    sort,
    ...(cursor ? { cursor } : {}),
    ...(q ? { q } : {}),
    ...(status !== "all" ? { status } : {}),
    ...(stock !== "all" ? { stock } : {}),
    ...(category !== ALL ? { category } : {}),
  };
  const list = useApiQuery("listProducts", { query }, { placeholderData: (prev) => prev });
  const categories = useApiQuery("listCategories");

  const clearFilters = () => {
    setQ("");
    setStatus("all");
    setStock("all");
    setCategory(ALL);
    resetPaging();
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 shadow-xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <SearchInput
            placeholder={t("searchPlaceholder")}
            defaultValue={q}
            onDebouncedChange={(v) => {
              setQ(v.trim());
              resetPaging();
            }}
            shortcut="/"
            containerClassName="lg:max-w-sm flex-1"
          />
          <SegmentedControl
            label={t("statusFilter")}
            size="sm"
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              resetPaging();
            }}
            options={[
              { value: "all", label: t("all") },
              { value: "active", label: t("statusActive") },
              { value: "draft", label: t("statusDraft") },
              { value: "archived", label: t("statusArchived") },
            ]}
          />
          <div className="flex flex-1 flex-wrap items-center gap-2 lg:justify-end">
            <Select
              value={stock}
              onValueChange={(v) => {
                setStock(v as StockFilter | "all");
                resetPaging();
              }}
            >
              <SelectTrigger size="sm" className="w-36" aria-label={t("stockFilter")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("stockAll")}</SelectItem>
                <SelectItem value="in_stock">{t("stockIn")}</SelectItem>
                <SelectItem value="low">{t("stockLow")}</SelectItem>
                <SelectItem value="out">{t("stockOut")}</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={category}
              onValueChange={(v) => {
                setCategory(v);
                resetPaging();
              }}
            >
              <SelectTrigger size="sm" className="w-40" aria-label={t("categoryFilter")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t("categoryAll")}</SelectItem>
                {categories.data?.items.map((c) => (
                  <SelectItem key={c.name} value={c.name}>
                    {c.name} · {fmt.number(c.productCount)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={sort}
              onValueChange={(v) => {
                setSort(v as Sort);
                resetPaging();
              }}
            >
              <SelectTrigger size="sm" className="w-40" aria-label={t("sort")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="updated_desc">{t("sortUpdated")}</SelectItem>
                <SelectItem value="name_asc">{t("sortName")}</SelectItem>
                <SelectItem value="price_asc">{t("sortPriceAsc")}</SelectItem>
                <SelectItem value="price_desc">{t("sortPriceDesc")}</SelectItem>
                <SelectItem value="stock_asc">{t("sortStock")}</SelectItem>
              </SelectContent>
            </Select>
            <SegmentedControl
              label={t("view")}
              size="sm"
              value={view}
              onValueChange={changeView}
              options={[
                { value: "grid", label: <span className="sr-only">{t("viewGrid")}</span>, icon: <LayoutGrid /> },
                { value: "table", label: <span className="sr-only">{t("viewTable")}</span>, icon: <List /> },
              ]}
            />
          </div>
        </div>
      </div>

      {list.isPending ? (
        view === "grid" ? (
          <GridSkeleton />
        ) : (
          <TableContainer>
            <div className="flex flex-col gap-3 p-4">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          </TableContainer>
        )
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} retrying={list.isFetching} />
      ) : list.data.items.length === 0 ? (
        filtersActive ? (
          <EmptyState
            icon={<SearchX />}
            tone="neutral"
            title={t("noResultsTitle")}
            description={t("noResultsDescription")}
            actions={
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                {t("clearFilters")}
              </Button>
            }
          />
        ) : (
          <Card className="py-6">
            <EmptyState
              size="lg"
              icon={<Package />}
              title={t("emptyTitle")}
              description={t("emptyDescription")}
              actions={
                canManage ? (
                  <>
                    <Link href="/products/new" className={buttonVariants({})}>
                      <PackagePlus />
                      {t("addFirst")}
                    </Link>
                    <Button variant="secondary" leftIcon={<Upload />} onClick={() => setImportOpen(true)}>
                      {t("importCsv")}
                    </Button>
                  </>
                ) : null
              }
              footer={
                <button type="button" onClick={() => void downloadCsvTemplate()} className="inline-flex items-center gap-1.5 text-13 text-fg-link hover:underline">
                  <FileSpreadsheet className="size-4" />
                  {t("downloadTemplate")}
                </button>
              }
            />
          </Card>
        )
      ) : (
        <div className={cn("flex flex-col gap-4 transition-opacity", list.isPlaceholderData && "opacity-60")}>
          {view === "grid" ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {list.data.items.map((p) => (
                <ProductCard key={p.id} p={p} fmt={fmt} />
              ))}
            </div>
          ) : (
            <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("colProduct")}</TableHead>
                    <TableHead align="end">{t("colVariants")}</TableHead>
                    <TableHead align="end">{t("colPrice")}</TableHead>
                    <TableHead>{t("colStock")}</TableHead>
                    <TableHead>{t("colStatus")}</TableHead>
                    <TableHead align="end">{t("colUpdated")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.data.items.map((p) => (
                    <TableRow key={p.id} interactive onClick={() => router.push(`/products/${p.id}`)}>
                      <TableCell>
                        <Link href={`/products/${p.id}`} className="flex items-center gap-3 focus-visible:outline-none" onClick={(e) => e.stopPropagation()}>
                          <Thumb url={p.imageUrl} name={p.name} className="size-10 shrink-0 rounded-lg border border-line" />
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate font-medium text-fg">{p.name}</span>
                            {p.category ? <span className="truncate text-xs text-fg-tertiary">{p.category}</span> : null}
                          </span>
                        </Link>
                      </TableCell>
                      <TableCell align="end">{fmt.number(p.variantCount)}</TableCell>
                      <TableCell align="end" className="font-medium">
                        {priceRange(p, fmt)}
                      </TableCell>
                      <TableCell>
                        <StockBadge level={stockLevel(p)} quantity={p.totalStock} />
                      </TableCell>
                      <TableCell>
                        <StatusPill status={p.status} />
                        {p.status === "active" ? <span className="text-13 text-fg-secondary">{t("statusActive")}</span> : null}
                      </TableCell>
                      <TableCell align="end" className="text-13 text-fg-tertiary">
                        {fmt.relative(p.updatedAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          <CursorPagination
            hasPrevious={cursors.length > 1}
            hasNext={Boolean(list.data.nextCursor)}
            loading={list.isFetching}
            onPrevious={() => setCursors((c) => c.slice(0, -1))}
            onNext={() => list.data.nextCursor && setCursors((c) => [...c, list.data.nextCursor ?? undefined])}
            summary={t("pageSummary", { page: fmt.number(cursors.length) })}
          />
        </div>
      )}

      {canManage ? <CsvImportDialog open={importOpen} onOpenChange={setImportOpen} /> : null}
    </div>
  );
}

/** Header actions (rendered by the page next to the title). */
export function ProductsHeaderActions() {
  const t = useTranslations("catalog.list");
  const { can } = useSession();
  const [importOpen, setImportOpen] = React.useState(false);
  if (!can("owner", "admin")) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="ghost" size="sm" leftIcon={<Download />} onClick={() => void downloadCsvTemplate()}>
        {t("template")}
      </Button>
      <Button variant="secondary" size="sm" leftIcon={<Upload />} onClick={() => setImportOpen(true)}>
        {t("importCsv")}
      </Button>
      <Link href="/products/new" className={buttonVariants({ size: "sm" })}>
        <PackagePlus />
        {t("newProduct")}
      </Link>
      <CsvImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}
