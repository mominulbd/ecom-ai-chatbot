"use client";

import type { CreateProductBody, Product, ProductStatus, ProductVariant, UpdateProductBody } from "@ecom/contracts";
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  ImagePlus,
  Layers,
  Loader2,
  Package,
  PackagePlus,
  Plus,
  RotateCcw,
  Save,
  Tag,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { FileDrop } from "@/components/ui/file-drop";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import { toLatinDigits } from "@/lib/format";
import { useApiMutation, useApiQuery, useInvalidate, useSetApiData } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { ChipsInput } from "./chips-input";
import { MoneyInput } from "./money-input";
import { StockAdjustDialog } from "./stock-adjust-dialog";
import { StockBadge } from "./stock-badge";
import { PRODUCT_IMAGE_MAX_BYTES, PRODUCT_IMAGE_TYPES, uploadProductImage } from "./upload";

/* --------------------------------- drafts ---------------------------------- */

interface OptionDraft {
  key: string;
  name: string;
  values: string[];
}

interface VariantDraft {
  key: string;
  id?: string;
  /** Option values in option order (matrix position). */
  values: string[];
  sku: string;
  priceMinor: number | null;
  priceValid: boolean;
  compareAtMinor: number | null;
  compareValid: boolean;
  /** For new variants: initial stock. Existing variants change stock via the adjust dialog. */
  stockQty: number;
  stockText: string;
  trackStock: boolean;
}

interface ImageDraft {
  key: string;
  imageId?: string;
  mediaAssetId: string | null;
  url: string;
  progress?: number;
  failed?: boolean;
}

interface FormState {
  name: string;
  description: string;
  category: string;
  status: ProductStatus;
  tags: string[];
  options: OptionDraft[];
  variants: VariantDraft[];
  /** Combination keys the user removed from the matrix. */
  excluded: string[];
  images: ImageDraft[];
}

let seq = 0;
const nextKey = () => `k${++seq}`;
const comboKey = (values: string[]) => values.map((v) => v.trim().toLowerCase()).join("|");
const MAX_IMAGES = 10;

function cartesian(lists: string[][]): string[][] {
  return lists.reduce<string[][]>((acc, list) => acc.flatMap((prefix) => list.map((v) => [...prefix, v])), [[]]);
}

function blankVariant(values: string[], template?: VariantDraft): VariantDraft {
  return {
    key: nextKey(),
    values,
    sku: "",
    priceMinor: template?.priceMinor ?? null,
    priceValid: true,
    compareAtMinor: template?.compareAtMinor ?? null,
    compareValid: true,
    stockQty: 0,
    stockText: "0",
    trackStock: template?.trackStock ?? true,
  };
}

/** Rebuilds the variant matrix after option changes, keeping existing rows (ids, prices, SKUs) where possible. */
function rebuildVariants(options: OptionDraft[], prev: VariantDraft[], excluded: string[]): VariantDraft[] {
  const active = options.filter((o) => o.name.trim() && o.values.length);
  if (!active.length) {
    const keep = prev.find((v) => v.values.length === 0) ?? prev[0];
    return [keep ? { ...keep, values: [] } : blankVariant([])];
  }
  const combos = cartesian(active.map((o) => o.values)).filter((c) => !excluded.includes(comboKey(c)));
  const used = new Set<string>();
  const template = prev[0];
  return combos.map((values) => {
    const k = comboKey(values);
    let match = prev.find((v) => !used.has(v.key) && comboKey(v.values) === k);
    if (!match) {
      const lower = values.map((v) => v.toLowerCase());
      match = prev.find((v) => !used.has(v.key) && v.values.length > 0 && v.values.every((x) => lower.includes(x.toLowerCase())));
      if (!match && prev.length === 1 && prev[0]!.values.length === 0) match = prev.find((v) => !used.has(v.key));
    }
    if (match) {
      used.add(match.key);
      return { ...match, values };
    }
    return blankVariant(values, template);
  });
}

function fromProduct(p: Product): FormState {
  const options: OptionDraft[] = p.optionNames.map((name) => ({
    key: nextKey(),
    name,
    values: [...new Set(p.variants.map((v) => v.options[name]).filter((x): x is string => Boolean(x)))],
  }));
  const variants: VariantDraft[] = p.variants.map((v) => ({
    key: nextKey(),
    id: v.id,
    values: p.optionNames.map((n) => v.options[n] ?? ""),
    sku: v.sku ?? "",
    priceMinor: v.priceMinor,
    priceValid: true,
    compareAtMinor: v.compareAtPriceMinor,
    compareValid: true,
    stockQty: v.stockQty,
    stockText: String(v.stockQty),
    trackStock: v.trackStock,
  }));
  const present = new Set(variants.map((v) => comboKey(v.values)));
  const excluded = options.length ? cartesian(options.map((o) => o.values)).map(comboKey).filter((k) => !present.has(k)) : [];
  return {
    name: p.name,
    description: p.description ?? "",
    category: p.category ?? "",
    status: p.status,
    tags: p.tags,
    options,
    variants,
    excluded,
    images: p.images.map((i) => ({ key: nextKey(), imageId: i.id, mediaAssetId: i.mediaAssetId, url: i.url })),
  };
}

const EMPTY: FormState = {
  name: "",
  description: "",
  category: "",
  status: "active",
  tags: [],
  options: [],
  variants: [blankVariant([])],
  excluded: [],
  images: [],
};

/* ------------------------------ sub components ------------------------------ */

function SectionCard({ icon, title, description, actions, children }: { icon: React.ReactNode; title: string; description?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader icon={icon} title={title} description={description} actions={actions} />
      <CardContent className="flex flex-col gap-4">{children}</CardContent>
    </Card>
  );
}

function EditorSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex flex-col gap-6">
        {[0, 1, 2].map((i) => (
          <Card key={i} className="p-5">
            <Skeleton className="mb-4 h-5 w-40" />
            <SkeletonText lines={3} />
          </Card>
        ))}
      </div>
      <Card className="h-fit p-5">
        <Skeleton className="mb-4 h-5 w-24" />
        <SkeletonText lines={4} />
      </Card>
    </div>
  );
}

/* --------------------------------- editor ---------------------------------- */

export function ProductEditor({ productId }: { productId?: string }) {
  const isNew = !productId;
  const query = useApiQuery("getProduct", { params: { productId: productId ?? "" } }, { enabled: !isNew });
  const t = useTranslations("catalog.editor");

  if (!isNew && query.isPending) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-9 w-64" />
        <EditorSkeleton />
      </div>
    );
  }
  if (!isNew && query.isError) {
    return (
      <ErrorState
        error={query.error}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
        actions={
          <Link href="/products" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            {t("backToList")}
          </Link>
        }
      />
    );
  }
  return <EditorForm key={query.data?.id ?? "new"} product={query.data ?? null} />;
}

function EditorForm({ product }: { product: Product | null }) {
  const t = useTranslations("catalog.editor");
  const ts = useTranslations("catalog.status");
  const fmt = useFormat();
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const invalidate = useInvalidate();
  const setData = useSetApiData();
  const { can } = useSession();
  const canManage = can("owner", "admin");

  const initial = React.useMemo(() => (product ? fromProduct(product) : { ...EMPTY, variants: [blankVariant([])] }), [product]);
  const [form, setForm] = React.useState<FormState>(initial);
  const [baseline, setBaseline] = React.useState(() => JSON.stringify(initial));
  const [submitted, setSubmitted] = React.useState(false);
  const [serverError, setServerError] = React.useState<unknown>(null);
  const [conflictSkus, setConflictSkus] = React.useState<string[]>([]);
  const [adjusting, setAdjusting] = React.useState<VariantDraft | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [bulkPrice, setBulkPrice] = React.useState<number | null>(null);
  const initialVariantIds = React.useRef(new Set(product?.variants.map((v) => v.id) ?? []));

  const categories = useApiQuery("listCategories");
  const create = useApiMutation("createProduct");
  const update = useApiMutation("updateProduct");
  const remove = useApiMutation("deleteProduct");
  const saving = create.isPending || update.isPending;

  const dirty = JSON.stringify(form) !== baseline;
  const uploading = form.images.some((i) => i.progress !== undefined && !i.failed);

  React.useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const patch = (p: Partial<FormState>) => setForm((f) => ({ ...f, ...p }));
  const setOptions = (options: OptionDraft[], excluded = form.excluded) =>
    setForm((f) => ({ ...f, options, excluded, variants: rebuildVariants(options, f.variants, excluded) }));
  const setVariant = (key: string, p: Partial<VariantDraft>) =>
    setForm((f) => ({ ...f, variants: f.variants.map((v) => (v.key === key ? { ...v, ...p } : v)) }));

  /* ------------------------------ validation ------------------------------ */

  const activeOptions = form.options.filter((o) => o.name.trim() && o.values.length);
  const errors = React.useMemo(() => {
    const e: { name?: string; options: Record<string, string>; variants: Record<string, string> } = { options: {}, variants: {} };
    if (!form.name.trim()) e.name = t("errors.nameRequired");
    const seen = new Set<string>();
    for (const o of form.options) {
      const n = o.name.trim().toLowerCase();
      if (!n) e.options[o.key] = t("errors.optionNameRequired");
      else if (seen.has(n)) e.options[o.key] = t("errors.optionNameDuplicate");
      else if (!o.values.length) e.options[o.key] = t("errors.optionValuesRequired");
      seen.add(n);
    }
    const skus = new Map<string, number>();
    for (const v of form.variants) {
      if (v.priceMinor === null || !v.priceValid) e.variants[v.key] = t("errors.priceRequired");
      else if (!v.compareValid) e.variants[v.key] = t("errors.priceInvalid");
      else if (!/^\d+$/.test(toLatinDigits(v.stockText.trim() || "0"))) e.variants[v.key] = t("errors.stockInvalid");
      const sku = v.sku.trim();
      if (sku) skus.set(sku, (skus.get(sku) ?? 0) + 1);
    }
    for (const v of form.variants) {
      const sku = v.sku.trim();
      if (sku && ((skus.get(sku) ?? 0) > 1 || conflictSkus.includes(sku))) e.variants[v.key] ??= t("errors.skuDuplicate");
    }
    if (!form.variants.length) e.variants["_"] = t("errors.variantRequired");
    return e;
  }, [form, conflictSkus, t]);
  const hasErrors = Boolean(errors.name) || Object.keys(errors.options).length > 0 || Object.keys(errors.variants).length > 0;

  /* --------------------------------- images -------------------------------- */

  const onImages = (files: File[]) => {
    const room = MAX_IMAGES - form.images.length;
    if (room <= 0) {
      toast.error(t("images.limit", { count: fmt.number(MAX_IMAGES) }));
      return;
    }
    for (const file of files.slice(0, room)) {
      const key = nextKey();
      const preview = URL.createObjectURL(file);
      setForm((f) => ({ ...f, images: [...f.images, { key, mediaAssetId: null, url: preview, progress: 0 }] }));
      const setImg = (p: Partial<ImageDraft>) => setForm((f) => ({ ...f, images: f.images.map((i) => (i.key === key ? { ...i, ...p } : i)) }));
      uploadProductImage(file, (progress) => setImg({ progress }))
        .then((asset) => {
          setImg({ mediaAssetId: asset.id, url: asset.url ?? preview, progress: undefined });
        })
        .catch((err: unknown) => {
          setImg({ failed: true });
          toast.error(t("images.failed", { name: file.name }), { description: errorMessage(err) });
        });
    }
  };
  const moveImage = (key: string, dir: -1 | 1) =>
    setForm((f) => {
      const idx = f.images.findIndex((i) => i.key === key);
      const to = idx + dir;
      if (idx < 0 || to < 0 || to >= f.images.length) return f;
      const images = [...f.images];
      [images[idx], images[to]] = [images[to]!, images[idx]!];
      return { ...f, images };
    });

  /* ---------------------------------- save --------------------------------- */

  const buildVariants = () =>
    form.variants.map((v) => {
      const options: Record<string, string> = {};
      activeOptions.forEach((o, i) => {
        const val = v.values[i];
        if (val) options[o.name.trim()] = val;
      });
      return {
        ...(v.id ? { id: v.id } : {}),
        sku: v.sku.trim() || null,
        options,
        priceMinor: v.priceMinor ?? 0,
        compareAtPriceMinor: v.compareAtMinor,
        stockQty: v.id ? v.stockQty : Number(toLatinDigits(v.stockText.trim() || "0")),
        trackStock: v.trackStock,
      };
    });

  const save = async () => {
    setSubmitted(true);
    setServerError(null);
    if (hasErrors || uploading) return;
    const images = form.images.filter((i) => !i.failed);
    const common = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      category: form.category.trim() || null,
      status: form.status,
      tags: form.tags,
      optionNames: activeOptions.map((o) => o.name.trim()),
      variants: buildVariants(),
      imageMediaIds: images.map((i) => i.mediaAssetId).filter((x): x is string => Boolean(x)),
    };
    try {
      if (!product) {
        const created = await create.mutateAsync({ body: common satisfies CreateProductBody });
        await invalidate("listProducts", "listCategories");
        toast.success(t("created"));
        setBaseline(JSON.stringify(form));
        router.replace(`/products/${created.id}`);
        return;
      }
      const keptIds = new Set(form.variants.map((v) => v.id).filter(Boolean));
      const removeVariantIds = [...initialVariantIds.current].filter((id) => !keptIds.has(id));
      let saved = await update.mutateAsync({
        params: { productId: product.id },
        body: { ...common, removeVariantIds } satisfies UpdateProductBody,
      });
      // Images without a media asset (CSV URLs) are managed individually.
      const removedExternal = (product.images ?? []).filter((pi) => !pi.mediaAssetId && !images.some((i) => i.imageId === pi.id));
      for (const img of removedExternal) {
        saved = await apiDeleteImage(product.id, img.id);
      }
      const desiredOrder = images.map((i) => (i.mediaAssetId ? saved.images.find((s) => s.mediaAssetId === i.mediaAssetId)?.id : i.imageId)).filter((x): x is string => Boolean(x));
      if (desiredOrder.length && desiredOrder.join() !== saved.images.map((s) => s.id).join()) {
        saved = await apiReorderImages(product.id, desiredOrder);
      }
      setData("getProduct", { params: { productId: product.id } }, () => saved);
      await invalidate("listProducts", "listCategories");
      initialVariantIds.current = new Set(saved.variants.map((v) => v.id));
      const next = fromProduct(saved);
      setForm(next);
      setBaseline(JSON.stringify(next));
      setConflictSkus([]);
      setSubmitted(false);
      toast.success(t("saved"));
    } catch (err) {
      setServerError(err);
      if (err instanceof ApiError && err.code === "CONFLICT" && Array.isArray(err.details?.["skus"])) {
        setConflictSkus(err.details["skus"] as string[]);
      }
    }
  };

  const deleteProduct = async () => {
    if (!product) return;
    try {
      await remove.mutateAsync({ params: { productId: product.id } });
      await invalidate("listProducts", "listCategories");
      toast.success(t("deleted"));
      router.push("/products");
    } catch (err) {
      toast.error(t("deleteFailed"), { description: errorMessage(err) });
    }
  };

  const onAdjusted = (v: ProductVariant) => {
    setForm((f) => ({ ...f, variants: f.variants.map((d) => (d.id === v.id ? { ...d, stockQty: v.stockQty, stockText: String(v.stockQty) } : d)) }));
    setBaseline((b) => {
      const parsed = JSON.parse(b) as FormState;
      parsed.variants = parsed.variants.map((d) => (d.id === v.id ? { ...d, stockQty: v.stockQty, stockText: String(v.stockQty) } : d));
      return JSON.stringify(parsed);
    });
  };

  /* -------------------------------- summary -------------------------------- */

  const prices = form.variants.map((v) => v.priceMinor).filter((p): p is number => p !== null);
  const tracked = form.variants.filter((v) => v.trackStock);
  const totalStock = tracked.reduce((s, v) => s + (v.id ? v.stockQty : Number(toLatinDigits(v.stockText || "0")) || 0), 0);
  const outOfStock = tracked.length === form.variants.length && totalStock === 0;
  const lowStock = !outOfStock && tracked.some((v) => (v.id ? v.stockQty : Number(toLatinDigits(v.stockText || "0"))) <= 5);

  const showErr = (msg?: string) => (submitted ? msg : undefined);
  const readOnly = !canManage;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[{ label: t("breadcrumb"), href: "/products" }, { label: product ? product.name : t("newTitle") }]}
        icon={product ? <Package /> : <PackagePlus />}
        title={product ? product.name : t("newTitle")}
        description={product ? t("editDescription") : t("newDescription")}
        meta={product ? <Badge tone={form.status === "active" ? "success" : "neutral"} dot>{ts(form.status)}</Badge> : null}
        actions={
          canManage ? (
            <div className="flex items-center gap-2">
              {product ? (
                <Button variant="danger-ghost" size="sm" leftIcon={<Trash2 />} onClick={() => setConfirmDelete(true)}>
                  {t("delete")}
                </Button>
              ) : null}
              <Button size="sm" leftIcon={<Save />} loading={saving} disabled={uploading || (!dirty && Boolean(product))} onClick={() => void save()}>
                {product ? t("save") : t("create")}
              </Button>
            </div>
          ) : null
        }
      />

      {readOnly ? <Alert tone="info">{t("readOnly")}</Alert> : null}
      {serverError ? (
        <Alert tone="danger" title={t("saveFailed")} onDismiss={() => setServerError(null)}>
          {errorMessage(serverError)}
          {serverError instanceof ApiError && serverError.fields ? (
            <ul className="mt-1 list-inside list-disc font-mono text-xs">
              {Object.entries(serverError.fields)
                .slice(0, 6)
                .map(([k, v]) => (
                  <li key={k}>
                    {k}: {v.join(", ")}
                  </li>
                ))}
            </ul>
          ) : null}
        </Alert>
      ) : null}

      <fieldset disabled={readOnly} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* Basics */}
          <SectionCard icon={<Package />} title={t("basics.title")} description={t("basics.description")}>
            <Field label={t("basics.name")} required error={showErr(errors.name)}>
              <Input value={form.name} maxLength={200} placeholder={t("basics.namePlaceholder")} onChange={(e) => patch({ name: e.target.value })} />
            </Field>
            <Field label={t("basics.descriptionLabel")} hint={t("basics.descriptionHint")}>
              <Textarea
                value={form.description}
                maxLength={5000}
                rows={5}
                autoResize
                maxRows={14}
                showCount
                placeholder={t("basics.descriptionPlaceholder")}
                onChange={(e) => patch({ description: e.target.value })}
              />
            </Field>
          </SectionCard>

          {/* Images */}
          <SectionCard
            icon={<ImagePlus />}
            title={t("images.title")}
            description={t("images.description", { count: fmt.number(MAX_IMAGES) })}
          >
            {form.images.length ? (
              <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
                {form.images.map((img, i) => (
                  <li key={img.key} className="group relative aspect-square overflow-hidden rounded-lg border border-line bg-subtle">
                    {/* eslint-disable-next-line @next/next/no-img-element -- R2/CDN URLs */}
                    <img src={img.url} alt="" className={cn("size-full object-cover", (img.progress !== undefined || img.failed) && "opacity-50")} />
                    {i === 0 ? (
                      <Badge size="sm" tone="solid" className="absolute start-1.5 top-1.5">
                        {t("images.cover")}
                      </Badge>
                    ) : null}
                    {img.progress !== undefined && !img.failed ? (
                      <div className="absolute inset-x-2 bottom-2 flex items-center gap-1.5 rounded-md bg-surface/90 px-2 py-1 text-11 tabular text-fg shadow-xs">
                        <Loader2 className="size-3 animate-spin" />
                        {fmt.percent(img.progress)}
                      </div>
                    ) : null}
                    {img.failed ? (
                      <div className="absolute inset-0 flex items-center justify-center text-danger-text">
                        <TriangleAlert className="size-5" />
                      </div>
                    ) : null}
                    {canManage ? (
                      <div className="absolute inset-x-1 bottom-1 flex justify-between opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                        <span className="flex gap-1">
                          <IconButton size="xs" variant="secondary" label={t("images.moveLeft")} disabled={i === 0} onClick={() => moveImage(img.key, -1)} icon={<ArrowLeft className="rtl:rotate-180" />} />
                          <IconButton
                            size="xs"
                            variant="secondary"
                            label={t("images.moveRight")}
                            disabled={i === form.images.length - 1}
                            onClick={() => moveImage(img.key, 1)}
                           icon={<ArrowRight className="rtl:rotate-180" />} />
                        </span>
                        <IconButton
                          size="xs"
                          variant="secondary"
                          label={t("images.remove")}
                          onClick={() => patch({ images: form.images.filter((x) => x.key !== img.key) })}
                         icon={<X />} />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {canManage && form.images.length < MAX_IMAGES ? (
              <FileDrop
                accept={PRODUCT_IMAGE_TYPES}
                multiple
                compact={form.images.length > 0}
                maxSize={PRODUCT_IMAGE_MAX_BYTES}
                onFiles={onImages}
                onReject={(m) => toast.error(m)}
                title={t("images.dropTitle")}
                hint={t("images.dropHint")}
              />
            ) : null}
          </SectionCard>

          {/* Options & variants */}
          <SectionCard
            icon={<Layers />}
            title={t("variants.title")}
            description={t("variants.description")}
            actions={
              canManage && form.options.length < 3 ? (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Plus />}
                  onClick={() => setOptions([...form.options, { key: nextKey(), name: form.options.length === 0 ? t("variants.defaultOption1") : t("variants.defaultOption2"), values: [] }])}
                >
                  {t("variants.addOption")}
                </Button>
              ) : null
            }
          >
            {form.options.length ? (
              <div className="flex flex-col gap-3">
                {form.options.map((o, oi) => (
                  <div key={o.key} className="grid gap-3 rounded-lg border border-line bg-subtle/60 p-3 sm:grid-cols-[180px_minmax(0,1fr)_auto] sm:items-start">
                    <Field label={t("variants.optionName", { n: fmt.number(oi + 1) })} error={showErr(errors.options[o.key])}>
                      <Input
                        value={o.name}
                        maxLength={40}
                        size="sm"
                        onChange={(e) => setOptions(form.options.map((x) => (x.key === o.key ? { ...x, name: e.target.value } : x)))}
                      />
                    </Field>
                    <Field label={t("variants.optionValues")} hint={t("variants.optionValuesHint")}>
                      <ChipsInput
                        values={o.values}
                        max={30}
                        placeholder={t("variants.optionValuesPlaceholder")}
                        removeLabel={(v) => t("variants.removeValue", { value: v })}
                        onChange={(values) => setOptions(form.options.map((x) => (x.key === o.key ? { ...x, values } : x)))}
                      />
                    </Field>
                    <IconButton
                      variant="ghost"
                      className="sm:mt-6"
                      label={t("variants.removeOption")}
                      onClick={() => setOptions(form.options.filter((x) => x.key !== o.key), [])}
                     icon={<Trash2 />} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-line bg-subtle/50 px-4 py-3 text-13 text-fg-secondary">{t("variants.noOptions")}</p>
            )}

            {form.variants.length > 1 && canManage ? (
              <div className="flex flex-wrap items-end gap-2 rounded-lg border border-line bg-surface p-3">
                <Field label={t("variants.bulkPrice")} className="w-44">
                  <MoneyInput size="sm" value={bulkPrice} onValueChange={(m) => setBulkPrice(m)} />
                </Field>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={bulkPrice === null}
                  onClick={() => setForm((f) => ({ ...f, variants: f.variants.map((v) => ({ ...v, priceMinor: bulkPrice, priceValid: true })) }))}
                >
                  {t("variants.applyAll", { count: fmt.number(form.variants.length) })}
                </Button>
                {form.excluded.length ? (
                  <Button variant="ghost" size="sm" leftIcon={<RotateCcw />} onClick={() => setOptions(form.options, [])}>
                    {t("variants.restoreRemoved", { count: fmt.number(form.excluded.length) })}
                  </Button>
                ) : null}
              </div>
            ) : null}

            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-subtle text-xs text-fg-secondary">
                  <tr className="border-b border-line">
                    <th className="px-3 py-2 text-start font-semibold">{t("variants.colVariant")}</th>
                    <th className="w-36 px-3 py-2 text-start font-semibold">{t("variants.colPrice")}</th>
                    <th className="w-36 px-3 py-2 text-start font-semibold">{t("variants.colCompareAt")}</th>
                    <th className="w-36 px-3 py-2 text-start font-semibold">{t("variants.colSku")}</th>
                    <th className="w-40 px-3 py-2 text-start font-semibold">{t("variants.colStock")}</th>
                    <th className="w-16 px-3 py-2 text-center font-semibold">{t("variants.colTrack")}</th>
                    {activeOptions.length ? <th className="w-10" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {form.variants.map((v) => {
                    const err = showErr(errors.variants[v.key]);
                    return (
                      <tr key={v.key} className={cn("border-b border-line-subtle align-top last:border-0", err && "bg-danger-subtle/40")}>
                        <td className="px-3 py-2.5">
                          {v.values.length ? (
                            <div className="flex flex-wrap gap-1">
                              {v.values.map((val, i) => (
                                <Badge key={i} tone="outline" size="sm">
                                  {val}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <span className="text-13 text-fg-secondary">{t("variants.single")}</span>
                          )}
                          {err ? <p className="mt-1 text-11 text-danger-text">{err}</p> : null}
                        </td>
                        <td className="px-3 py-2">
                          <MoneyInput
                            size="sm"
                            aria-label={t("variants.colPrice")}
                            value={v.priceMinor}
                            invalid={Boolean(submitted && (v.priceMinor === null || !v.priceValid))}
                            onValueChange={(m, ok) => setVariant(v.key, { priceMinor: m, priceValid: ok })}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <MoneyInput
                            size="sm"
                            aria-label={t("variants.colCompareAt")}
                            value={v.compareAtMinor}
                            onValueChange={(m, ok) => setVariant(v.key, { compareAtMinor: m, compareValid: ok })}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            size="sm"
                            aria-label={t("variants.colSku")}
                            className="font-mono text-13"
                            maxLength={64}
                            value={v.sku}
                            onChange={(e) => {
                              setVariant(v.key, { sku: e.target.value });
                              if (conflictSkus.length) setConflictSkus([]);
                            }}
                          />
                        </td>
                        <td className="px-3 py-2">
                          {v.id ? (
                            <div className="flex h-8 items-center gap-2">
                              {v.trackStock ? (
                                <StockBadge level={v.stockQty <= 0 ? "out" : v.stockQty <= 5 ? "low" : "in"} quantity={v.stockQty} />
                              ) : (
                                <StockBadge level="in" tracked={false} />
                              )}
                              {v.trackStock ? (
                                <Button
                                  variant="link"
                                  size="xs"
                                  onClick={() => setAdjusting(v)}
                                  className="text-13"
                                >
                                  {t("variants.adjust")}
                                </Button>
                              ) : null}
                            </div>
                          ) : (
                            <Input
                              size="sm"
                              inputMode="numeric"
                              aria-label={t("variants.colStock")}
                              className="tabular"
                              disabled={!v.trackStock}
                              value={v.stockText}
                              onChange={(e) => setVariant(v.key, { stockText: e.target.value })}
                            />
                          )}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <Switch size="sm" aria-label={t("variants.colTrack")} checked={v.trackStock} onCheckedChange={(c) => setVariant(v.key, { trackStock: c })} />
                        </td>
                        {activeOptions.length ? (
                          <td className="px-1 py-2">
                            <IconButton
                              variant="ghost"
                              size="sm"
                              label={t("variants.removeVariant")}
                              disabled={form.variants.length <= 1}
                              onClick={() => setOptions(form.options, [...form.excluded, comboKey(v.values)])}
                             icon={<X />} />
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-fg-tertiary">{t("variants.footnote")}</p>
          </SectionCard>
        </div>

        {/* Sidebar */}
        <div className="flex flex-col gap-6 lg:sticky lg:top-20 lg:h-fit">
          <SectionCard icon={<Tag />} title={t("organize.title")}>
            <Field label={t("organize.status")}>
              <Select value={form.status} onValueChange={(v) => patch({ status: v as ProductStatus })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">{ts("active")}</SelectItem>
                  <SelectItem value="draft">{ts("draft")}</SelectItem>
                  <SelectItem value="archived">{ts("archived")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <p className="-mt-2 text-xs text-fg-tertiary">{t(`organize.statusHint.${form.status}`)}</p>
            <Field label={t("organize.category")} hint={t("organize.categoryHint")}>
              <Input list="ecom-product-categories" value={form.category} maxLength={80} onChange={(e) => patch({ category: e.target.value })} />
            </Field>
            <datalist id="ecom-product-categories">
              {categories.data?.items.map((c) => (
                <option key={c.name} value={c.name} />
              ))}
            </datalist>
            <Field label={t("organize.tags")} hint={t("organize.tagsHint")}>
              <ChipsInput
                values={form.tags}
                max={20}
                placeholder={t("organize.tagsPlaceholder")}
                removeLabel={(v) => t("variants.removeValue", { value: v })}
                onChange={(tags) => patch({ tags })}
              />
            </Field>
          </SectionCard>

          <SectionCard icon={<Boxes />} title={t("summary.title")}>
            <dl className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-0.5 rounded-lg bg-subtle px-3 py-2">
                <dt className="text-11 text-fg-tertiary">{t("summary.variants")}</dt>
                <dd className="text-lg font-semibold tabular">{fmt.number(form.variants.length)}</dd>
              </div>
              <div className="flex flex-col gap-0.5 rounded-lg bg-subtle px-3 py-2">
                <dt className="text-11 text-fg-tertiary">{t("summary.stock")}</dt>
                <dd className="text-lg font-semibold tabular">{tracked.length ? fmt.number(totalStock) : "∞"}</dd>
              </div>
              <div className="col-span-2 flex flex-col gap-0.5 rounded-lg bg-subtle px-3 py-2">
                <dt className="text-11 text-fg-tertiary">{t("summary.price")}</dt>
                <dd className="text-lg font-semibold tabular">
                  {prices.length ? (Math.min(...prices) === Math.max(...prices) ? fmt.bdt(prices[0]!) : `${fmt.bdt(Math.min(...prices))} – ${fmt.bdt(Math.max(...prices))}`) : "—"}
                </dd>
              </div>
            </dl>
            {tracked.length ? <StockBadge level={outOfStock ? "out" : lowStock ? "low" : "in"} size="md" /> : null}
            <p className="text-xs text-fg-tertiary">{t("summary.aiNote")}</p>
          </SectionCard>
        </div>
      </fieldset>

      {canManage && dirty ? (
        <div className="sticky bottom-4 z-20 rounded-xl border border-line bg-surface-raised/95 px-4 py-3 shadow-lg backdrop-blur">
          <div className="flex items-center justify-between gap-3">
            <span className="text-13 text-fg-secondary">{uploading ? t("uploadingNote") : t("unsaved")}</span>
            <div className="flex gap-2">
              {product ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const reset = fromProduct(product);
                    setForm(reset);
                    setBaseline(JSON.stringify(reset));
                    setSubmitted(false);
                    setServerError(null);
                  }}
                >
                  {t("discard")}
                </Button>
              ) : null}
              <Button size="sm" leftIcon={<Save />} loading={saving} disabled={uploading} onClick={() => void save()}>
                {product ? t("save") : t("create")}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {product ? (
        <StockAdjustDialog
          productId={product.id}
          variant={
            adjusting
              ? {
                  id: adjusting.id!,
                  title: adjusting.values.length ? adjusting.values.join(" / ") : t("variants.single"),
                  stockQty: adjusting.stockQty,
                  sku: adjusting.sku || null,
                }
              : null
          }
          onOpenChange={(o) => !o && setAdjusting(null)}
          onAdjusted={onAdjusted}
        />
      ) : null}

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent size="sm">
          <DialogHeader icon={<Trash2 />}>
            <DialogTitle>{t("deleteTitle")}</DialogTitle>
            <DialogDescription>{t("deleteDescription", { name: product?.name ?? "" })}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Alert tone="warning">{t("deleteNote")}</Alert>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              {t("cancel")}
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => void deleteProduct()}>
              {t("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ----------------------- image endpoints (raw calls) ----------------------- */

function apiDeleteImage(productId: string, imageId: string): Promise<Product> {
  return api.call("deleteProductImage", { params: { productId, imageId } });
}
function apiReorderImages(productId: string, imageIds: string[]): Promise<Product> {
  return api.call("reorderProductImages", { params: { productId }, body: { imageIds } });
}
