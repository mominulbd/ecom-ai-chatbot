"use client";

import type { ProductVariant } from "@ecom/contracts";
import { ChevronRight, ImageOff, PackageSearch, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SearchInput } from "@/components/ui/search-input";
import { SkeletonListItem } from "@/components/ui/skeleton";
import { useFormat } from "@/hooks/use-format";
import { useApiQuery } from "@/lib/query";
import { cn } from "@/lib/utils";
import { StockBadge } from "./stock-badge";

export interface PickedVariant {
  variantId: string;
  productId: string;
  productName: string;
  variantTitle: string | null;
  sku: string | null;
  imageUrl: string | null;
  priceMinor: number;
  stockQty: number;
  trackStock: boolean;
}

function VariantRows({ productId, onPick }: { productId: string; onPick: (v: PickedVariant) => void }) {
  const t = useTranslations("orders.picker");
  const fmt = useFormat();
  const q = useApiQuery("getProduct", { params: { productId } });
  if (q.isPending)
    return (
      <div className="ps-14 pe-3">
        <SkeletonListItem />
      </div>
    );
  if (q.isError) return <ErrorState size="sm" error={q.error} onRetry={() => void q.refetch()} />;
  const p = q.data;
  const pick = (v: ProductVariant) =>
    onPick({
      variantId: v.id,
      productId: p.id,
      productName: p.name,
      variantTitle: p.optionNames.length ? v.title : null,
      sku: v.sku,
      imageUrl: p.images.find((i) => i.variantId === v.id)?.url ?? p.images[0]?.url ?? null,
      priceMinor: v.priceMinor,
      stockQty: v.stockQty,
      trackStock: v.trackStock,
    });
  return (
    <ul className="flex flex-col gap-1 pb-2 ps-14 pe-2">
      {p.variants.map((v) => {
        const out = v.trackStock && v.stockQty <= 0;
        return (
          <li key={v.id} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-hover">
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-13 font-medium">{p.optionNames.length ? v.title : t("single")}</span>
              {v.sku ? <span className="font-mono text-11 text-fg-tertiary">{v.sku}</span> : null}
            </div>
            <span className="tabular text-13 font-semibold">{fmt.bdt(v.priceMinor)}</span>
            {v.trackStock ? (
              <StockBadge level={v.stockQty <= 0 ? "out" : v.stockQty <= 5 ? "low" : "in"} quantity={v.stockQty} />
            ) : (
              <StockBadge level="in" tracked={false} />
            )}
            <Button size="xs" variant={out ? "ghost" : "brand-subtle"} leftIcon={<Plus />} onClick={() => pick(v)}>
              {t("add")}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

/** Search products and add a specific variant to a cart. Out-of-stock variants can still be added (server warns). */
export function ProductPicker({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (o: boolean) => void; onPick: (v: PickedVariant) => void }) {
  const t = useTranslations("orders.picker");
  const fmt = useFormat();
  const [q, setQ] = React.useState("");
  const [expanded, setExpanded] = React.useState<string | null>(null);
  const list = useApiQuery("listProducts", { query: { limit: 20, sort: "name_asc", status: "active", ...(q ? { q } : {}) } }, { enabled: open });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader icon={<PackageSearch />}>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-3">
          <SearchInput autoFocus placeholder={t("search")} onDebouncedChange={(v) => setQ(v.trim())} />
          <div className="max-h-[52vh] overflow-y-auto rounded-lg border border-line">
            {list.isPending ? (
              <div className="p-3">
                {Array.from({ length: 5 }, (_, i) => (
                  <SkeletonListItem key={i} />
                ))}
              </div>
            ) : list.isError ? (
              <ErrorState size="sm" error={list.error} onRetry={() => void list.refetch()} />
            ) : list.data.items.length === 0 ? (
              <EmptyState size="sm" tone="neutral" icon={<PackageSearch />} title={t("empty")} />
            ) : (
              <ul className="divide-y divide-line-subtle">
                {list.data.items.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setExpanded((e) => (e === p.id ? null : p.id))}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-start hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
                      aria-expanded={expanded === p.id}
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-subtle text-fg-tertiary">
                        {p.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element -- R2/CDN URLs
                          <img src={p.imageUrl} alt="" className="size-full object-cover" />
                        ) : (
                          <ImageOff className="size-4" />
                        )}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium">{p.name}</span>
                        <span className="text-xs text-fg-tertiary">
                          {t("variants", { count: fmt.number(p.variantCount) })} · {fmt.bdt(p.minPriceMinor)}
                        </span>
                      </span>
                      <ChevronRight className={cn("size-4 text-fg-tertiary transition-transform rtl:rotate-180", expanded === p.id && "rotate-90 rtl:rotate-90")} />
                    </button>
                    {expanded === p.id ? <VariantRows productId={p.id} onPick={onPick} /> : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
