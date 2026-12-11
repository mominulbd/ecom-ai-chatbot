import { Head, Link, router } from '@inertiajs/react';
import {
    AlertCircle,
    ArrowLeft,
    Check,
    CheckCircle2,
    Copy,
    ImagePlus,
    Plus,
    Sparkles,
    Star,
    Trash2,
    X,
} from 'lucide-react';
import * as React from 'react';
import { http } from '@/components/commerce/http';
import { MoneyInput } from '@/components/commerce/money-input';
import { StockBadge } from '@/components/commerce/stock-badge';
import type {
    AiFact,
    Category,
    Product,
    ProductImage,
    Variant,
} from '@/components/commerce/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardAction,
    CardDescription,
    CardHeader,
    CardTitle,
    CardTitles,
} from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { TagInput } from '@/components/ui/tag-input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toaster';
import { t as translate, useT } from '@/i18n';
import {
    formatBDT,
    formatDateTime,
    formatNumber,
    toLatinDigits,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { store as uploadRoute } from '@/routes/commerce/products/images';
import { duplicate, index, store, update } from '@/routes/commerce/products';

type Wrapped<T> = { data: T } | T;
type Props = {
    product: Wrapped<Product> | null;
    categories: Wrapped<Category[]>;
    can?: { manage: boolean };
};

type VariantRow = {
    key: string;
    id?: string;
    options: Record<string, string>;
    sku: string;
    price_minor: number | null;
    stock_qty: number | null;
    track_stock: boolean;
    is_active: boolean;
    reserved: number;
};
type ImageRow = {
    key: string;
    id?: string;
    media_asset_id?: string;
    url: string;
    uploading?: boolean;
};
type Option = { name: string; values: string[] };

function unwrap<T>(v: Wrapped<T>): T {
    return v &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        'data' in (v as object)
        ? (v as { data: T }).data
        : (v as T);
}

const FACT_PRESETS = ['material', 'care', 'delivery', 'return_policy'] as const;
const comboKey = (o: Record<string, string>, names: string[]) =>
    names.map((n) => o[n] ?? '').join('\u0001');

function cartesian(options: Option[]): Record<string, string>[] {
    const used = options.filter((o) => o.name.trim() && o.values.length > 0);

    return used.reduce<Record<string, string>[]>(
        (acc, o) =>
            acc.flatMap((a) => o.values.map((v) => ({ ...a, [o.name]: v }))),
        [{}],
    );
}

function skuPart(s: string): string {
    const latin = s
        .normalize('NFKD')
        .replace(/[^A-Za-z0-9]/g, '')
        .toUpperCase();

    return (
        latin.slice(0, 3) ||
        String(
            Math.abs(
                Array.from(s, (c) => c.charCodeAt(0)).reduce(
                    (a, n) => (a * 31 + n) | 0,
                    7,
                ),
            ) % 100,
        ).padStart(2, '0')
    );
}

/** Product editor (Figma 34:124866): basics, images, pricing, colour × size variant matrix, AI facts, visibility. */
export default function ProductEdit(props: Props) {
    const t = useT();
    const product = props.product ? unwrap(props.product) : null;
    const categories = unwrap(props.categories);
    const canManage = props.can?.manage ?? true;

    const initialOptions: Option[] = React.useMemo(() => {
        const names = product?.option_names ?? [];

        return names.map((n) => ({
            name: n,
            values: [
                ...new Set(
                    (product?.variants ?? [])
                        .map((v) => v.options[n])
                        .filter(Boolean),
                ),
            ],
        }));
    }, [product]);

    const [name, setName] = React.useState(product?.name ?? '');
    const [nameEn, setNameEn] = React.useState(product?.name_en ?? '');
    const [description, setDescription] = React.useState(
        product?.description ?? '',
    );
    const [categoryId, setCategoryId] = React.useState<string | null>(
        product?.category_id ?? null,
    );
    const [sku, setSku] = React.useState(product?.sku ?? '');
    const [tags, setTags] = React.useState<string[]>(product?.tags ?? []);
    const [status, setStatus] = React.useState<Product['status']>(
        product?.status ?? 'active',
    );
    const [price, setPrice] = React.useState<number | null>(
        product?.price_minor ?? null,
    );
    const [compare, setCompare] = React.useState<number | null>(
        product?.compare_at_price_minor ?? null,
    );
    const [cost, setCost] = React.useState<number | null>(
        product?.cost_price_minor ?? null,
    );
    const [minPrice, setMinPrice] = React.useState<number | null>(
        product?.min_price_minor ?? null,
    );
    const [negotiation, setNegotiation] = React.useState(
        product?.ai_negotiation ?? false,
    );
    const [hideSoldOut, setHideSoldOut] = React.useState(
        product?.hide_when_sold_out ?? false,
    );
    const [lowAlert, setLowAlert] = React.useState(
        product?.low_stock_alert ?? true,
    );
    const [lowThreshold, setLowThreshold] = React.useState<number | null>(
        product?.low_stock_threshold ?? null,
    );
    const [options, setOptions] = React.useState<Option[]>(initialOptions);
    const [variants, setVariants] = React.useState<VariantRow[]>(() =>
        (product?.variants ?? []).map((v: Variant) => ({
            key: v.id,
            id: v.id,
            options: v.options ?? {},
            sku: v.sku ?? '',
            price_minor: v.price_minor,
            stock_qty: v.stock_qty,
            track_stock: v.track_stock,
            is_active: v.is_active,
            reserved: v.reserved_qty,
        })),
    );
    const [images, setImages] = React.useState<ImageRow[]>(() =>
        (product?.images ?? []).map((i: ProductImage) => ({
            key: i.id,
            id: i.id,
            url: i.url,
        })),
    );
    const [facts, setFacts] = React.useState<AiFact[]>(() => {
        const existing = product?.ai_facts ?? [];

        return existing.length > 0
            ? existing
            : FACT_PRESETS.map((k) => ({
                  label: translate(`commerce.editor.fact.${k}`),
                  value: '',
              }));
    });
    const [errors, setErrors] = React.useState<Record<string, string>>({});
    const [saving, setSaving] = React.useState(false);
    const [stockSingle, setStockSingle] = React.useState<number | null>(
        product?.variants?.length === 1 ? product.variants[0].stock_qty : null,
    );
    const fileInput = React.useRef<HTMLInputElement>(null);

    const optionNames = options.map((o) => o.name.trim()).filter(Boolean);
    const hasOptions = options.some(
        (o) => o.name.trim() && o.values.length > 0,
    );

    // Keep the variant rows in step with the option matrix (existing rows keep their id/stock/price).
    React.useEffect(() => {
        if (!hasOptions) {
            return;
        }

        const combos = cartesian(options);
        setVariants((prev) => {
            const byKey = new Map(
                prev.map((v) => [comboKey(v.options, optionNames), v]),
            );

            return combos.map((o) => {
                const hit = byKey.get(comboKey(o, optionNames));

                return (
                    hit ?? {
                        key: `new-${comboKey(o, optionNames)}`,
                        options: o,
                        sku: sku
                            ? [
                                  sku,
                                  ...optionNames.map((n) => skuPart(o[n])),
                              ].join('-')
                            : '',
                        price_minor: price,
                        stock_qty: 0,
                        track_stock: true,
                        is_active: true,
                        reserved: 0,
                    }
                );
            });
        });
    }, [JSON.stringify(options)]); // eslint-disable-line react-hooks/exhaustive-deps

    const upload = async (files: File[]) => {
        for (const file of files.slice(0, 10 - images.length)) {
            const key = `up-${Math.random().toString(36).slice(2)}`;
            const preview = URL.createObjectURL(file);
            setImages((p) => [...p, { key, url: preview, uploading: true }]);
            const fd = new FormData();
            fd.append('file', file);

            try {
                const r = await http<{ media_asset_id: string; url: string }>(
                    uploadRoute().url,
                    { body: fd },
                );
                setImages((p) =>
                    p.map((i) =>
                        i.key === key
                            ? {
                                  key,
                                  media_asset_id: r.media_asset_id,
                                  url: r.url,
                              }
                            : i,
                    ),
                );
            } catch (e) {
                setImages((p) => p.filter((i) => i.key !== key));
                toast.error(
                    (e as Error).message || t('commerce.editor.upload_failed'),
                );
            }
        }
    };

    const save = () => {
        setSaving(true);
        setErrors({});
        const rows = hasOptions
            ? variants
            : [
                  {
                      ...(variants[0] ?? {
                          key: 'single',
                          options: {},
                          track_stock: true,
                          is_active: true,
                          reserved: 0,
                      }),
                      options: {},
                      sku,
                      price_minor: price,
                      stock_qty: stockSingle ?? 0,
                  },
              ];
        const payload = {
            name,
            name_en: nameEn || null,
            description: description || null,
            category_id: categoryId,
            sku: sku || null,
            status,
            tags,
            option_names: hasOptions ? optionNames : [],
            price_minor: price,
            compare_at_price_minor: compare,
            cost_price_minor: cost,
            min_price_minor: negotiation ? minPrice : null,
            ai_negotiation: negotiation,
            hide_when_sold_out: hideSoldOut,
            low_stock_alert: lowAlert,
            low_stock_threshold: lowThreshold,
            ai_facts: facts.filter((f) => f.label.trim() !== ''),
            variants: rows.map((v) => ({
                id: v.id ?? null,
                sku: v.sku || null,
                options: v.options,
                price_minor: v.price_minor ?? price ?? 0,
                compare_at_price_minor: compare,
                stock_qty: v.stock_qty ?? 0,
                track_stock: v.track_stock,
                is_active: v.is_active,
            })),
            images: images
                .filter((i) => !i.uploading)
                .map((i) =>
                    i.id
                        ? { id: i.id }
                        : { media_asset_id: i.media_asset_id, url: i.url },
                ),
        };
        const opts = {
            preserveScroll: true,
            onError: (e: Record<string, string>) => {
                setErrors(e);
                toast.error(t('commerce.editor.fix_errors'));
            },
            onFinish: () => setSaving(false),
        };

        if (product) {
            router.patch(update(product.id).url, payload, opts);
        } else {
            router.post(store().url, payload, opts);
        }
    };

    // Live readiness preview (mirrors ProductRules::aiReadiness).
    const filledFacts = facts.filter((f) => (f.value ?? '').trim() !== '');
    const checks = [
        {
            key: 'basics',
            ok:
                name.trim() !== '' &&
                (hasOptions
                    ? variants.every((v) => (v.price_minor ?? 0) > 0)
                    : (price ?? 0) > 0),
        },
        { key: 'description', ok: description.trim().length >= 100 },
        {
            key: 'images',
            ok:
                images.length >=
                Math.max(2, hasOptions ? Math.min(4, variants.length) : 1),
        },
        {
            key: 'variants',
            ok: hasOptions
                ? variants.every((v) => v.sku.trim() !== '')
                : sku.trim() !== '',
        },
        {
            key: 'return_policy',
            ok: filledFacts.some((f) =>
                /রিটার্ন|return/i.test(`${f.label} ${f.value}`),
            ),
        },
        { key: 'material', ok: filledFacts.length >= 2 },
    ];
    const score = Math.round(
        (checks.filter((c) => c.ok).length / checks.length) * 100,
    );
    const totalStock = hasOptions
        ? variants.reduce((a, v) => a + (v.stock_qty ?? 0), 0)
        : (stockSingle ?? 0);
    const soldOutVariants = hasOptions
        ? variants.filter(
              (v) => v.track_stock && (v.stock_qty ?? 0) - v.reserved <= 0,
          ).length
        : 0;
    const discountPct =
        compare && price && compare > price
            ? Math.round(((compare - price) / compare) * 100)
            : null;
    const margin = cost && price ? price - cost : null;

    return (
        <>
            <Head title={product ? product.name : t('commerce.products.new')} />
            <div className="flex flex-col gap-6">
                <div className="flex flex-wrap items-start gap-4">
                    <Link
                        href={index().url}
                        className="flex size-10 shrink-0 items-center justify-center rounded-md border border-default bg-surface text-secondary hover:bg-hover"
                        aria-label={t('commerce.common.back')}
                    >
                        <ArrowLeft className="size-5 rtl:rotate-180" />
                    </Link>
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="truncate text-h2 text-primary">
                                {product
                                    ? name || product.name
                                    : t('commerce.products.new')}
                            </h1>
                            {product ? (
                                <Badge
                                    tone={
                                        status === 'active'
                                            ? 'success'
                                            : 'neutral'
                                    }
                                    dot
                                    size="sm"
                                >
                                    {t(`commerce.product_status.${status}`)}
                                </Badge>
                            ) : null}
                            <Badge tone="ai" size="sm">
                                {t('commerce.editor.ai_ready_pct', {
                                    pct: formatNumber(score),
                                })}
                            </Badge>
                        </div>
                        {product ? (
                            <p className="mt-1 text-body-sm text-secondary">
                                {t('commerce.editor.last_updated', {
                                    when: formatDateTime(product.updated_at),
                                })}
                            </p>
                        ) : null}
                    </div>
                    {canManage ? (
                        <div className="flex flex-wrap items-center gap-2">
                            {product ? (
                                <Button
                                    variant="secondary"
                                    leadingIcon={<Copy />}
                                    onClick={() =>
                                        router.post(duplicate(product.id).url)
                                    }
                                >
                                    {t('commerce.products.duplicate')}
                                </Button>
                            ) : null}
                            <Button
                                leadingIcon={<Check />}
                                loading={saving}
                                onClick={save}
                            >
                                {product
                                    ? t('core.common.save_changes')
                                    : t('commerce.editor.create')}
                            </Button>
                        </div>
                    ) : null}
                </div>

                <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                    <div className="flex min-w-0 flex-col gap-6">
                        <Card elevation="xs">
                            <CardTitles>
                                <CardTitle>
                                    {t('commerce.editor.basics')}
                                </CardTitle>
                                <CardDescription>
                                    {t('commerce.editor.basics_hint')}
                                </CardDescription>
                            </CardTitles>
                            <div className="grid gap-4 md:grid-cols-2">
                                <Field
                                    label={t('commerce.editor.name_bn')}
                                    required
                                    error={errors.name}
                                >
                                    <Input
                                        value={name}
                                        onChange={(e) =>
                                            setName(e.target.value)
                                        }
                                        maxLength={200}
                                    />
                                </Field>
                                <Field
                                    label={t('commerce.editor.name_en')}
                                    error={errors.name_en}
                                >
                                    <Input
                                        value={nameEn}
                                        onChange={(e) =>
                                            setNameEn(e.target.value)
                                        }
                                        maxLength={200}
                                    />
                                </Field>
                                <Field
                                    label={t('commerce.editor.description')}
                                    error={errors.description}
                                    hint={t(
                                        'commerce.editor.description_hint',
                                        { n: formatNumber(description.length) },
                                    )}
                                    className="md:col-span-2"
                                >
                                    <Textarea
                                        value={description}
                                        onChange={(e) =>
                                            setDescription(e.target.value)
                                        }
                                        rows={4}
                                        maxLength={5000}
                                    />
                                </Field>
                                <Field
                                    label={t('commerce.products.category')}
                                    error={errors.category_id}
                                >
                                    {(ids) => (
                                        <Select
                                            value={categoryId ?? 'none'}
                                            onValueChange={(v) =>
                                                setCategoryId(
                                                    v === 'none' ? null : v,
                                                )
                                            }
                                        >
                                            <SelectTrigger id={ids.id}>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="none">
                                                    {t(
                                                        'commerce.editor.no_category',
                                                    )}
                                                </SelectItem>
                                                {categories.map((c) => (
                                                    <SelectItem
                                                        key={c.id}
                                                        value={c.id}
                                                    >
                                                        {c.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    )}
                                </Field>
                                <Field label="SKU" error={errors.sku}>
                                    <Input
                                        value={sku}
                                        onChange={(e) =>
                                            setSku(e.target.value.toUpperCase())
                                        }
                                        maxLength={64}
                                        className="font-mono"
                                    />
                                </Field>
                                <Field
                                    label={t('commerce.editor.tags')}
                                    hint={t('commerce.editor.tags_hint')}
                                    className="md:col-span-2"
                                >
                                    {(ids) => (
                                        <TagInput
                                            id={ids.id}
                                            value={tags}
                                            onChange={setTags}
                                            max={30}
                                            placeholder={t(
                                                'commerce.editor.add_tag',
                                            )}
                                            removeLabel={(x) =>
                                                `${t('core.common.remove')} ${x}`
                                            }
                                        />
                                    )}
                                </Field>
                            </div>
                        </Card>

                        <Card elevation="xs">
                            <CardHeader>
                                <CardTitles>
                                    <CardTitle>
                                        {t('commerce.editor.images')}
                                    </CardTitle>
                                    <CardDescription>
                                        {t('commerce.editor.images_hint')}
                                    </CardDescription>
                                </CardTitles>
                                <CardAction>
                                    <Badge size="sm">
                                        {formatNumber(images.length)}/
                                        {formatNumber(10)}
                                    </Badge>
                                </CardAction>
                            </CardHeader>
                            <div className="flex flex-wrap gap-3">
                                {images.map((img, i) => (
                                    <div
                                        key={img.key}
                                        className={cn(
                                            'group relative size-24 overflow-hidden rounded-lg border bg-subtle',
                                            i === 0
                                                ? 'border-2 border-brand'
                                                : 'border-default',
                                        )}
                                    >
                                        <img
                                            src={img.url}
                                            alt=""
                                            className={cn(
                                                'size-full object-cover',
                                                img.uploading && 'opacity-50',
                                            )}
                                        />
                                        {i === 0 ? (
                                            <span className="absolute start-1 top-1 rounded-sm bg-brand px-1.5 text-label-sm text-on-brand">
                                                {t('commerce.editor.cover')}
                                            </span>
                                        ) : null}
                                        {canManage ? (
                                            <div className="absolute inset-x-1 bottom-1 hidden justify-end gap-1 group-focus-within:flex group-hover:flex">
                                                {i > 0 ? (
                                                    <button
                                                        type="button"
                                                        className="flex size-6 items-center justify-center rounded-sm bg-surface/90 text-secondary"
                                                        aria-label={t(
                                                            'commerce.editor.make_cover',
                                                        )}
                                                        onClick={() =>
                                                            setImages((p) => [
                                                                p[i],
                                                                ...p.filter(
                                                                    (_, j) =>
                                                                        j !== i,
                                                                ),
                                                            ])
                                                        }
                                                    >
                                                        <Star className="size-3.5" />
                                                    </button>
                                                ) : null}
                                                <button
                                                    type="button"
                                                    className="flex size-6 items-center justify-center rounded-sm bg-surface/90 text-danger-text"
                                                    aria-label={t(
                                                        'core.common.remove',
                                                    )}
                                                    onClick={() =>
                                                        setImages((p) =>
                                                            p.filter(
                                                                (_, j) =>
                                                                    j !== i,
                                                            ),
                                                        )
                                                    }
                                                >
                                                    <X className="size-3.5" />
                                                </button>
                                            </div>
                                        ) : null}
                                    </div>
                                ))}
                                {canManage && images.length < 10 ? (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            fileInput.current?.click()
                                        }
                                        onDragOver={(e) => e.preventDefault()}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            void upload(
                                                [
                                                    ...e.dataTransfer.files,
                                                ].filter((f) =>
                                                    f.type.startsWith('image/'),
                                                ),
                                            );
                                        }}
                                        className="flex size-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-strong text-caption text-secondary hover:bg-hover"
                                    >
                                        <ImagePlus className="size-5" />
                                        {t('commerce.editor.add_image')}
                                    </button>
                                ) : null}
                                <input
                                    ref={fileInput}
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    multiple
                                    hidden
                                    onChange={(e) => {
                                        void upload([
                                            ...(e.target.files ?? []),
                                        ]);
                                        e.target.value = '';
                                    }}
                                />
                            </div>
                            {errors.images ? (
                                <p className="text-caption text-danger-text">
                                    {errors.images}
                                </p>
                            ) : null}
                            <p className="flex items-center gap-1.5 text-caption text-tertiary">
                                <AlertCircle className="size-3.5" />
                                {t('commerce.editor.images_tip')}
                            </p>
                        </Card>

                        <Card elevation="xs">
                            <CardTitles>
                                <CardTitle>
                                    {t('commerce.editor.pricing')}
                                </CardTitle>
                                <CardDescription>
                                    {t('commerce.editor.pricing_hint')}
                                </CardDescription>
                            </CardTitles>
                            <div className="grid gap-4 md:grid-cols-3">
                                <Field
                                    label={t('commerce.editor.price')}
                                    required
                                    error={errors.price_minor}
                                >
                                    <MoneyInput
                                        value={price}
                                        onChange={setPrice}
                                    />
                                </Field>
                                <Field
                                    label={t('commerce.editor.compare_at')}
                                    error={errors.compare_at_price_minor}
                                    hint={
                                        discountPct
                                            ? t(
                                                  'commerce.editor.discount_shown',
                                                  {
                                                      pct: formatNumber(
                                                          discountPct,
                                                      ),
                                                  },
                                              )
                                            : undefined
                                    }
                                >
                                    <MoneyInput
                                        value={compare}
                                        onChange={setCompare}
                                    />
                                </Field>
                                <Field
                                    label={t('commerce.editor.cost')}
                                    error={errors.cost_price_minor}
                                    hint={
                                        margin !== null && price
                                            ? t('commerce.editor.margin', {
                                                  amount: formatBDT(margin),
                                                  pct: formatNumber(
                                                      Math.round(
                                                          (margin / price) *
                                                              100,
                                                      ),
                                                  ),
                                              })
                                            : undefined
                                    }
                                >
                                    <MoneyInput
                                        value={cost}
                                        onChange={setCost}
                                    />
                                </Field>
                            </div>
                            <div className="flex flex-col gap-3 rounded-md bg-accent-subtle p-4">
                                <Switch
                                    labelPosition="start"
                                    checked={negotiation}
                                    onCheckedChange={setNegotiation}
                                    label={
                                        <span className="text-accent-text">
                                            {t('commerce.editor.negotiation')}
                                        </span>
                                    }
                                    description={
                                        negotiation && minPrice
                                            ? t(
                                                  'commerce.editor.negotiation_hint',
                                                  {
                                                      amount: formatBDT(
                                                          minPrice,
                                                      ),
                                                  },
                                              )
                                            : t(
                                                  'commerce.editor.negotiation_off',
                                              )
                                    }
                                />
                                {negotiation ? (
                                    <Field
                                        label={t('commerce.editor.min_price')}
                                        error={errors.min_price_minor}
                                        className="max-w-60"
                                    >
                                        <MoneyInput
                                            value={minPrice}
                                            onChange={setMinPrice}
                                        />
                                    </Field>
                                ) : null}
                            </div>
                        </Card>

                        <Card elevation="xs">
                            <CardHeader>
                                <CardTitles>
                                    <CardTitle>
                                        {t('commerce.editor.variants')}
                                    </CardTitle>
                                    <CardDescription>
                                        {t('commerce.editor.variants_hint')}
                                    </CardDescription>
                                </CardTitles>
                                {canManage && options.length < 3 ? (
                                    <CardAction>
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            leadingIcon={<Plus />}
                                            onClick={() =>
                                                setOptions((o) => [
                                                    ...o,
                                                    {
                                                        name:
                                                            o.length === 0
                                                                ? t(
                                                                      'commerce.editor.colour',
                                                                  )
                                                                : t(
                                                                      'commerce.editor.size',
                                                                  ),
                                                        values: [],
                                                    },
                                                ])
                                            }
                                        >
                                            {t('commerce.editor.add_option')}
                                        </Button>
                                    </CardAction>
                                ) : null}
                            </CardHeader>
                            {options.map((o, i) => (
                                <div
                                    key={i}
                                    className="grid items-start gap-3 md:grid-cols-[140px_minmax(0,1fr)_auto]"
                                >
                                    <Input
                                        size="sm"
                                        value={o.name}
                                        aria-label={t(
                                            'commerce.editor.option_name',
                                        )}
                                        onChange={(e) =>
                                            setOptions((p) =>
                                                p.map((x, j) =>
                                                    j === i
                                                        ? {
                                                              ...x,
                                                              name: e.target
                                                                  .value,
                                                          }
                                                        : x,
                                                ),
                                            )
                                        }
                                    />
                                    <TagInput
                                        value={o.values}
                                        onChange={(v) =>
                                            setOptions((p) =>
                                                p.map((x, j) =>
                                                    j === i
                                                        ? { ...x, values: v }
                                                        : x,
                                                ),
                                            )
                                        }
                                        placeholder={t(
                                            'commerce.editor.option_values',
                                        )}
                                        max={20}
                                        removeLabel={(x) =>
                                            `${t('core.common.remove')} ${x}`
                                        }
                                    />
                                    <button
                                        type="button"
                                        className="flex size-8 items-center justify-center rounded-md text-secondary hover:bg-hover hover:text-danger-text"
                                        aria-label={t('core.common.remove')}
                                        onClick={() =>
                                            setOptions((p) =>
                                                p.filter((_, j) => j !== i),
                                            )
                                        }
                                    >
                                        <Trash2 className="size-4" />
                                    </button>
                                </div>
                            ))}
                            {errors.variants || errors.option_names ? (
                                <p className="text-caption text-danger-text">
                                    {errors.variants ?? errors.option_names}
                                </p>
                            ) : null}

                            {hasOptions ? (
                                <div className="overflow-x-auto rounded-lg border border-default">
                                    <table className="w-full min-w-[640px] text-body-sm">
                                        <thead className="bg-subtle text-caption text-secondary">
                                            <tr>
                                                <th className="px-3 py-2 text-start font-medium">
                                                    {t(
                                                        'commerce.editor.variant',
                                                    )}
                                                </th>
                                                <th className="px-3 py-2 text-start font-medium">
                                                    SKU
                                                </th>
                                                <th className="px-3 py-2 text-start font-medium">
                                                    {t('commerce.editor.price')}
                                                </th>
                                                <th className="px-3 py-2 text-start font-medium">
                                                    {t(
                                                        'commerce.products.col.stock',
                                                    )}
                                                </th>
                                                <th className="px-3 py-2 text-start font-medium">
                                                    {t('commerce.editor.state')}
                                                </th>
                                                <th className="px-3 py-2 text-start font-medium">
                                                    {t(
                                                        'commerce.products.col.active',
                                                    )}
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-subtle">
                                            {variants.map((v, i) => {
                                                const avail =
                                                    (v.stock_qty ?? 0) -
                                                    v.reserved;
                                                const state = !v.track_stock
                                                    ? 'untracked'
                                                    : avail <= 0
                                                      ? 'out'
                                                      : avail <=
                                                          (lowThreshold ?? 3)
                                                        ? 'low'
                                                        : 'in';
                                                const setV = (
                                                    patch: Partial<VariantRow>,
                                                ) =>
                                                    setVariants((p) =>
                                                        p.map((x, j) =>
                                                            j === i
                                                                ? {
                                                                      ...x,
                                                                      ...patch,
                                                                  }
                                                                : x,
                                                        ),
                                                    );

                                                return (
                                                    <tr key={v.key}>
                                                        <td className="px-3 py-2 text-label text-primary">
                                                            {optionNames
                                                                .map(
                                                                    (n) =>
                                                                        v
                                                                            .options[
                                                                            n
                                                                        ],
                                                                )
                                                                .join(' · ')}
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            <Input
                                                                size="sm"
                                                                value={v.sku}
                                                                onChange={(e) =>
                                                                    setV({
                                                                        sku: e.target.value.toUpperCase(),
                                                                    })
                                                                }
                                                                className="font-mono"
                                                                containerClassName="w-36"
                                                                invalid={Boolean(
                                                                    errors[
                                                                        `variants.${i}.sku`
                                                                    ],
                                                                )}
                                                                aria-label="SKU"
                                                            />
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            <MoneyInput
                                                                value={
                                                                    v.price_minor
                                                                }
                                                                onChange={(m) =>
                                                                    setV({
                                                                        price_minor:
                                                                            m,
                                                                    })
                                                                }
                                                                className="w-28"
                                                                invalid={Boolean(
                                                                    errors[
                                                                        `variants.${i}.price_minor`
                                                                    ],
                                                                )}
                                                            />
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            <Input
                                                                size="sm"
                                                                inputMode="numeric"
                                                                value={
                                                                    v.stock_qty ===
                                                                    null
                                                                        ? ''
                                                                        : formatNumber(
                                                                              v.stock_qty,
                                                                          )
                                                                }
                                                                onChange={(
                                                                    e,
                                                                ) => {
                                                                    const n =
                                                                        toLatinDigits(
                                                                            e
                                                                                .target
                                                                                .value,
                                                                        ).replace(
                                                                            /\D/g,
                                                                            '',
                                                                        );
                                                                    setV({
                                                                        stock_qty:
                                                                            n ===
                                                                            ''
                                                                                ? null
                                                                                : Number(
                                                                                      n,
                                                                                  ),
                                                                    });
                                                                }}
                                                                containerClassName="w-20"
                                                                invalid={
                                                                    state ===
                                                                    'out'
                                                                }
                                                                aria-label={t(
                                                                    'commerce.products.col.stock',
                                                                )}
                                                            />
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            <StockBadge
                                                                state={state}
                                                            />
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            <Switch
                                                                checked={
                                                                    v.is_active
                                                                }
                                                                onCheckedChange={(
                                                                    x,
                                                                ) =>
                                                                    setV({
                                                                        is_active:
                                                                            x,
                                                                    })
                                                                }
                                                                aria-label={t(
                                                                    'commerce.products.col.active',
                                                                )}
                                                            />
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <Field
                                    label={t('commerce.editor.stock')}
                                    className="max-w-48"
                                    error={errors['variants.0.stock_qty']}
                                >
                                    <Input
                                        inputMode="numeric"
                                        value={
                                            stockSingle === null
                                                ? ''
                                                : formatNumber(stockSingle)
                                        }
                                        onChange={(e) => {
                                            const n = toLatinDigits(
                                                e.target.value,
                                            ).replace(/\D/g, '');
                                            setStockSingle(
                                                n === '' ? null : Number(n),
                                            );
                                        }}
                                    />
                                </Field>
                            )}
                            <p className="text-caption text-tertiary">
                                {t('commerce.editor.stock_summary', {
                                    total: formatNumber(totalStock),
                                    out: formatNumber(soldOutVariants),
                                })}
                            </p>
                        </Card>

                        <Card elevation="xs">
                            <CardHeader>
                                <CardTitles>
                                    <CardTitle>
                                        {t('commerce.editor.ai_facts')}
                                    </CardTitle>
                                    <CardDescription>
                                        {t('commerce.editor.ai_facts_hint')}
                                    </CardDescription>
                                </CardTitles>
                                <CardAction>
                                    <Badge tone="warning" size="sm">
                                        {formatNumber(filledFacts.length)}/
                                        {formatNumber(facts.length)}{' '}
                                        {t('commerce.editor.filled')}
                                    </Badge>
                                </CardAction>
                            </CardHeader>
                            <div className="flex flex-col gap-3">
                                {facts.map((f, i) => (
                                    <div
                                        key={i}
                                        className="grid items-center gap-2 md:grid-cols-[160px_minmax(0,1fr)_auto]"
                                    >
                                        <Input
                                            size="sm"
                                            value={f.label}
                                            aria-label={t(
                                                'commerce.editor.question',
                                            )}
                                            onChange={(e) =>
                                                setFacts((p) =>
                                                    p.map((x, j) =>
                                                        j === i
                                                            ? {
                                                                  ...x,
                                                                  label: e
                                                                      .target
                                                                      .value,
                                                              }
                                                            : x,
                                                    ),
                                                )
                                            }
                                        />
                                        <Input
                                            size="sm"
                                            value={f.value ?? ''}
                                            placeholder={t(
                                                'commerce.editor.answer_placeholder',
                                            )}
                                            aria-label={f.label}
                                            onChange={(e) =>
                                                setFacts((p) =>
                                                    p.map((x, j) =>
                                                        j === i
                                                            ? {
                                                                  ...x,
                                                                  value: e
                                                                      .target
                                                                      .value,
                                                              }
                                                            : x,
                                                    ),
                                                )
                                            }
                                        />
                                        <button
                                            type="button"
                                            className="flex size-8 items-center justify-center rounded-md text-secondary hover:bg-hover"
                                            aria-label={t('core.common.remove')}
                                            onClick={() =>
                                                setFacts((p) =>
                                                    p.filter((_, j) => j !== i),
                                                )
                                            }
                                        >
                                            <X className="size-4" />
                                        </button>
                                    </div>
                                ))}
                                {facts.length < 20 ? (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        leadingIcon={<Plus />}
                                        className="self-start"
                                        onClick={() =>
                                            setFacts((p) => [
                                                ...p,
                                                { label: '', value: '' },
                                            ])
                                        }
                                    >
                                        {t('commerce.editor.add_fact')}
                                    </Button>
                                ) : null}
                            </div>
                        </Card>
                    </div>

                    <div className="flex flex-col gap-6">
                        <Card elevation="xs">
                            <div className="flex items-center gap-2">
                                <Sparkles className="size-5 text-accent-text" />
                                <span className="flex-1 text-title text-primary">
                                    {t('commerce.editor.readiness')}
                                </span>
                                <span className="text-title text-accent-text tabular">
                                    {formatNumber(score)}%
                                </span>
                            </div>
                            <Progress
                                value={score}
                                tone="ai"
                                aria-label={t('commerce.editor.readiness')}
                            />
                            <ul className="flex flex-col gap-2">
                                {checks.map((c) => (
                                    <li
                                        key={c.key}
                                        className={cn(
                                            'flex items-center gap-2 text-body-sm',
                                            c.ok
                                                ? 'text-primary'
                                                : 'text-warning-text',
                                        )}
                                    >
                                        {c.ok ? (
                                            <CheckCircle2 className="size-4 text-success-text" />
                                        ) : (
                                            <AlertCircle className="size-4" />
                                        )}
                                        {t(`commerce.editor.check.${c.key}`)}
                                    </li>
                                ))}
                            </ul>
                        </Card>

                        <Card elevation="xs">
                            <CardTitle>
                                {t('commerce.editor.ai_preview')}
                            </CardTitle>
                            <div className="flex flex-col gap-2 rounded-md bg-subtle p-3 text-body-sm">
                                <div className="max-w-[85%] self-start rounded-lg bg-surface px-3 py-2 text-primary shadow-xs">
                                    {t('commerce.editor.preview_q', {
                                        name: name || '…',
                                    })}
                                </div>
                                <div className="max-w-[85%] self-end rounded-lg bg-brand-subtle px-3 py-2 text-primary">
                                    {t('commerce.editor.preview_a', {
                                        name: name || '…',
                                        price: price ? formatBDT(price) : '—',
                                        stock:
                                            totalStock > 0
                                                ? t('commerce.stock.in')
                                                : t('commerce.stock.out'),
                                    })}
                                </div>
                            </div>
                        </Card>

                        <Card elevation="xs">
                            <CardTitle>
                                {t('commerce.editor.visibility')}
                            </CardTitle>
                            <div className="flex flex-col gap-3">
                                <Switch
                                    checked={status === 'active'}
                                    disabled={status === 'archived'}
                                    onCheckedChange={(v) =>
                                        setStatus(v ? 'active' : 'draft')
                                    }
                                    label={t('commerce.editor.active')}
                                />
                                <Switch
                                    checked={hideSoldOut}
                                    onCheckedChange={setHideSoldOut}
                                    label={t('commerce.editor.hide_sold_out')}
                                />
                                <Switch
                                    checked={lowAlert}
                                    onCheckedChange={setLowAlert}
                                    label={t('commerce.editor.low_alert', {
                                        n: formatNumber(lowThreshold ?? 3),
                                    })}
                                />
                                {lowAlert ? (
                                    <Field
                                        label={t(
                                            'commerce.editor.low_threshold',
                                        )}
                                        className="ps-12"
                                    >
                                        <Input
                                            size="sm"
                                            inputMode="numeric"
                                            value={
                                                lowThreshold === null
                                                    ? ''
                                                    : formatNumber(lowThreshold)
                                            }
                                            placeholder={formatNumber(3)}
                                            onChange={(e) => {
                                                const n = toLatinDigits(
                                                    e.target.value,
                                                ).replace(/\D/g, '');
                                                setLowThreshold(
                                                    n === '' ? null : Number(n),
                                                );
                                            }}
                                            containerClassName="w-24"
                                        />
                                    </Field>
                                ) : null}
                                {product ? (
                                    <Select
                                        value={status}
                                        onValueChange={(v) =>
                                            setStatus(v as Product['status'])
                                        }
                                    >
                                        <SelectTrigger
                                            size="sm"
                                            aria-label={t(
                                                'commerce.editor.status',
                                            )}
                                        >
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {(
                                                [
                                                    'active',
                                                    'draft',
                                                    'archived',
                                                ] as const
                                            ).map((s) => (
                                                <SelectItem key={s} value={s}>
                                                    {t(
                                                        `commerce.product_status.${s}`,
                                                    )}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                ) : null}
                            </div>
                        </Card>
                    </div>
                </div>
            </div>
        </>
    );
}

ProductEdit.layout = (props: Props) => ({
    breadcrumbs: [
        { label: translate('commerce.nav.orders_products') },
        { label: translate('commerce.nav.products'), href: index().url },
        {
            label: props.product
                ? unwrap(props.product).name
                : translate('commerce.products.new'),
        },
    ],
    content: 'wide',
});
