import { Head, Link, router } from '@inertiajs/react';
import {
    Bookmark,
    Check,
    CheckCircle2,
    Plus,
    Search,
    Trash2,
    UserRound,
} from 'lucide-react';
import * as React from 'react';
import { CourierHistorySlot } from '@/components/commerce/courier-slots';
import { http } from '@/components/commerce/http';
import { MoneyInput } from '@/components/commerce/money-input';
import { ProductThumb } from '@/components/commerce/product-thumb';
import { QtyStepper } from '@/components/commerce/qty-stepper';
import type {
    CommerceSettings,
    CustomerSummary,
    Geo,
    Order,
    Variant,
    Zone,
} from '@/components/commerce/types';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardDescription,
    CardHeader,
    CardTitle,
    CardTitles,
} from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { t as translate, useLocale, useT } from '@/i18n';
import { formatBDT, formatNumber, toLatinDigits } from '@/lib/format';
import { test as testAddress } from '@/routes/commerce/delivery-zones';
import {
    index,
    quote as quoteRoute,
    show,
    store,
    update,
} from '@/routes/commerce/orders';
import {
    customers as searchCustomers,
    variants as searchVariants,
} from '@/routes/commerce/orders/search';

type Wrapped<T> = { data: T } | T;
type Props = {
    order: Wrapped<Order> | null;
    prefill: {
        conversation_id: string | null;
        channel: string | null;
        contact: CustomerSummary | null;
    };
    zones: Wrapped<Zone[]>;
    geo: Geo;
    settings: Wrapped<CommerceSettings>;
};

type Line = {
    variant_id: string;
    quantity: number;
    name: string;
    title: string;
    image: string | null;
    price: number;
    available: number | null;
};
type Quote = {
    subtotal_minor: number;
    delivery_charge_minor: number;
    discount_minor: number;
    total_minor: number;
    delivery_zone: {
        id: string;
        name: string;
        charge_minor: number;
        min_days: number | null;
        max_days: number | null;
    } | null;
    stock_issues: {
        variant_id: string;
        requested: number;
        available: number;
    }[];
};

function unwrap<T>(v: Wrapped<T>): T {
    return v &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        'data' in (v as object)
        ? (v as { data: T }).data
        : (v as T);
}

/** New / edit order (Figma 33:65685). `?conversation=&contact=` prefill the customer and link the chat. */
export default function OrderForm(props: Props) {
    const t = useT();
    const locale = useLocale();
    const order = props.order ? unwrap(props.order) : null;
    const contact0 = props.prefill.contact;
    const [contact, setContact] = React.useState<CustomerSummary | null>(
        contact0,
    );
    const [phone, setPhone] = React.useState(
        order?.customer.phone_local ?? contact0?.phone_local ?? '',
    );
    const [name, setName] = React.useState(
        order?.customer.name ?? contact0?.name ?? '',
    );
    const [address, setAddress] = React.useState(
        order?.customer.address ?? contact0?.address ?? '',
    );
    const [district, setDistrict] = React.useState<string | null>(
        order?.customer.district ?? contact0?.district ?? null,
    );
    const [area, setArea] = React.useState<string | null>(
        order?.customer.area ?? contact0?.area ?? null,
    );
    const [discount, setDiscount] = React.useState<number | null>(
        order?.discount_minor || null,
    );
    const [note, setNote] = React.useState(order?.note ?? '');
    const [internal, setInternal] = React.useState(order?.internal_note ?? '');
    const [lines, setLines] = React.useState<Line[]>(
        () =>
            order?.items?.map((i) => ({
                variant_id: i.variant_id ?? '',
                quantity: i.quantity,
                name: i.product_name,
                title: i.variant_title ?? '',
                image: i.image_url,
                price: i.unit_price_minor,
                available: null,
            })) ?? [],
    );
    const [quote, setQuote] = React.useState<Quote | null>(null);
    const [errors, setErrors] = React.useState<Record<string, string>>({});
    const [saving, setSaving] = React.useState<'draft' | 'confirmed' | null>(
        null,
    );
    const [matches, setMatches] = React.useState<CustomerSummary[]>([]);

    const geo = props.geo;
    const districtOptions = React.useMemo(
        () =>
            geo.districts.map((d) => ({
                value: d.value,
                label: locale === 'bn' ? d.bn : d.en,
            })),
        [geo, locale],
    );
    const areaOptions = React.useMemo(
        () =>
            geo.areas
                .filter((a) => !district || a.district === district)
                .map((a) => ({
                    value: a.value,
                    label: locale === 'bn' ? a.bn : a.en,
                })),
        [geo, district, locale],
    );

    // Live quote: subtotal, zone + delivery charge (free-delivery rule), discount, stock issues.
    React.useEffect(() => {
        const ctrl = new AbortController();
        const id = setTimeout(() => {
            http<Quote>(quoteRoute().url, {
                body: {
                    district,
                    area,
                    discount_minor: discount ?? 0,
                    items: lines
                        .filter((l) => l.variant_id)
                        .map((l) => ({
                            variant_id: l.variant_id,
                            quantity: l.quantity,
                        })),
                },
                signal: ctrl.signal,
            })
                .then(setQuote)
                .catch(() => undefined);
        }, 250);

        return () => {
            clearTimeout(id);
            ctrl.abort();
        };
    }, [district, area, discount, lines]);

    // Phone lookup → existing customer (prior orders) suggestion.
    React.useEffect(() => {
        const digits = toLatinDigits(phone).replace(/\D/g, '');

        if (
            digits.length < 5 ||
            (contact &&
                contact.phone_local &&
                toLatinDigits(contact.phone_local).replace(/\D/g, '') ===
                    digits)
        ) {
            setMatches([]);

            return;
        }

        const ctrl = new AbortController();
        const id = setTimeout(() => {
            http<{ data: CustomerSummary[] }>(
                searchCustomers({ query: { q: digits } }).url,
                { signal: ctrl.signal },
            )
                .then((r) => setMatches(r.data))
                .catch(() => undefined);
        }, 300);

        return () => {
            clearTimeout(id);
            ctrl.abort();
        };
    }, [phone, contact]);

    const pickContact = (c: CustomerSummary) => {
        setContact(c);
        setPhone(c.phone_local ?? '');
        setName(c.name ?? '');
        if (c.address) {
            setAddress(c.address);
        }
        if (c.district) {
            setDistrict(c.district);
        }
        if (c.area) {
            setArea(c.area);
        }
        setMatches([]);
    };

    const detectFromAddress = () => {
        if (address.trim().length < 4 || area) {
            return;
        }

        http<{
            district: string | null;
            thana: string | null;
            area: string | null;
        }>(testAddress().url, { body: { address } })
            .then((r) => {
                if (r.district) {
                    setDistrict(r.district);
                    setArea(r.area ?? r.thana);
                }
            })
            .catch(() => undefined);
    };

    const submit = (status: 'draft' | 'confirmed') => {
        setSaving(status);
        setErrors({});
        const payload = {
            status,
            contact_id: contact?.id ?? null,
            conversation_id: props.prefill.conversation_id,
            create_contact: !contact,
            customer_name: name,
            customer_phone: phone,
            shipping_address: address,
            district,
            area,
            discount_minor: discount ?? 0,
            note: note || null,
            internal_note: internal || null,
            items: lines.map((l) => ({
                variant_id: l.variant_id,
                quantity: l.quantity,
            })),
        };
        const opts = {
            preserveScroll: true,
            onError: (e: Record<string, string>) => setErrors(e),
            onFinish: () => setSaving(null),
        };

        if (order) {
            const { status: _s, ...rest } = payload; // eslint-disable-line @typescript-eslint/no-unused-vars
            router.patch(update(order.id).url, rest, opts);
        } else {
            router.post(store().url, payload, opts);
        }
    };

    const issues = new Map(
        (quote?.stock_issues ?? []).map((i) => [i.variant_id, i]),
    );
    const itemCount = lines.reduce((a, l) => a + l.quantity, 0);
    const zone = quote?.delivery_zone;

    return (
        <>
            <Head
                title={
                    order
                        ? t('commerce.orders.edit_title', {
                              number: order.display_number,
                          })
                        : t('commerce.orders.new')
                }
            />
            <div className="flex flex-col gap-6">
                <div className="flex flex-wrap items-start gap-4">
                    <div className="min-w-0 flex-1">
                        <h1 className="text-h2 text-primary">
                            {order
                                ? t('commerce.orders.edit_title', {
                                      number: order.display_number,
                                  })
                                : t('commerce.orders.new')}
                        </h1>
                        <p className="mt-1 text-body-sm text-secondary">
                            {t('commerce.orders.form_hint')}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="ghost" asChild>
                            <Link
                                href={order ? show(order.id).url : index().url}
                            >
                                {t('core.common.cancel')}
                            </Link>
                        </Button>
                        {order ? (
                            <Button
                                leadingIcon={<Check />}
                                loading={saving !== null}
                                onClick={() => submit('confirmed')}
                            >
                                {t('core.common.save_changes')}
                            </Button>
                        ) : (
                            <>
                                <Button
                                    variant="secondary"
                                    leadingIcon={<Bookmark />}
                                    loading={saving === 'draft'}
                                    disabled={saving !== null}
                                    onClick={() => submit('draft')}
                                >
                                    {t('commerce.orders.save_draft')}
                                </Button>
                                <Button
                                    leadingIcon={<Check />}
                                    loading={saving === 'confirmed'}
                                    disabled={saving !== null}
                                    onClick={() => submit('confirmed')}
                                >
                                    {t('commerce.orders.create')}
                                </Button>
                            </>
                        )}
                    </div>
                </div>

                {errors.items || errors.code ? (
                    <Alert type="error" title={errors.items ?? errors.code} />
                ) : null}

                {/* Slot: courier delivery history / fraud check for this phone (COURIERS module). */}
                <CourierHistorySlot contact={contact} phone={phone || null} />

                <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_348px]">
                    <div className="flex min-w-0 flex-col gap-6">
                        <Card elevation="xs">
                            <CardHeader>
                                <CardTitles>
                                    <CardTitle>
                                        {t('commerce.orders.customer')}
                                    </CardTitle>
                                    <CardDescription>
                                        {t('commerce.orders.customer_hint')}
                                    </CardDescription>
                                </CardTitles>
                            </CardHeader>
                            <div className="grid gap-4 md:grid-cols-2">
                                <Field
                                    label={t('commerce.orders.phone')}
                                    required
                                    error={errors.customer_phone}
                                    hint={
                                        contact
                                            ? t('commerce.orders.returning', {
                                                  name: contact.name,
                                                  count: formatNumber(
                                                      contact.orders_count,
                                                  ),
                                              })
                                            : undefined
                                    }
                                >
                                    <Input
                                        leadingIcon={<Search />}
                                        inputMode="tel"
                                        value={phone}
                                        onChange={(e) => {
                                            setPhone(e.target.value);
                                            if (contact) {
                                                setContact(null);
                                            }
                                        }}
                                        placeholder="01XXX-XXXXXX"
                                    />
                                </Field>
                                <Field
                                    label={t('commerce.orders.name')}
                                    required
                                    error={errors.customer_name}
                                >
                                    <Input
                                        value={name}
                                        onChange={(e) =>
                                            setName(e.target.value)
                                        }
                                    />
                                </Field>
                                {matches.length > 0 ? (
                                    <ul className="flex flex-col gap-1 rounded-md border border-default bg-surface p-1 md:col-span-2">
                                        {matches.map((m) => (
                                            <li key={m.id}>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        pickContact(m)
                                                    }
                                                    className="flex w-full items-center gap-3 rounded-sm px-3 py-2 text-start hover:bg-hover"
                                                >
                                                    <UserRound className="size-4 text-tertiary" />
                                                    <span className="text-label text-primary">
                                                        {m.name}
                                                    </span>
                                                    <span className="text-body-sm text-secondary tabular">
                                                        {m.phone_local}
                                                    </span>
                                                    <span className="ms-auto text-caption text-tertiary">
                                                        {t(
                                                            'commerce.orders.n_orders',
                                                            {
                                                                count: formatNumber(
                                                                    m.orders_count,
                                                                ),
                                                            },
                                                        )}
                                                    </span>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                ) : null}
                                <Field
                                    label={t('commerce.orders.full_address')}
                                    required
                                    error={errors.shipping_address}
                                    className="md:col-span-2"
                                >
                                    <Input
                                        value={address}
                                        onChange={(e) =>
                                            setAddress(e.target.value)
                                        }
                                        onBlur={detectFromAddress}
                                    />
                                </Field>
                                <Field
                                    label={t('commerce.orders.district')}
                                    error={errors.district}
                                >
                                    {(ids) => (
                                        <Combobox
                                            {...ids}
                                            options={districtOptions}
                                            value={district}
                                            onValueChange={(v) => {
                                                setDistrict(v);
                                                setArea(null);
                                            }}
                                            placeholder={t(
                                                'commerce.orders.select_district',
                                            )}
                                            searchPlaceholder={t(
                                                'core.common.search',
                                            )}
                                        />
                                    )}
                                </Field>
                                <Field
                                    label={t('commerce.orders.thana')}
                                    error={errors.area}
                                >
                                    {(ids) => (
                                        <Combobox
                                            {...ids}
                                            options={areaOptions}
                                            value={area}
                                            onValueChange={setArea}
                                            clearable
                                            placeholder={t(
                                                'commerce.orders.select_thana',
                                            )}
                                            searchPlaceholder={t(
                                                'core.common.search',
                                            )}
                                            emptyText={t(
                                                'commerce.orders.no_thana',
                                            )}
                                        />
                                    )}
                                </Field>
                            </div>
                            {zone ? (
                                <div className="flex items-center gap-2 rounded-md bg-success-subtle px-3 py-2 text-body-sm text-success-text">
                                    <CheckCircle2 className="size-4 shrink-0" />
                                    {t('commerce.orders.zone_detected', {
                                        zone: zone.name,
                                        charge: formatBDT(zone.charge_minor),
                                        days: zone.min_days
                                            ? t('commerce.zones.days', {
                                                  min: formatNumber(
                                                      zone.min_days,
                                                  ),
                                                  max: formatNumber(
                                                      zone.max_days ??
                                                          zone.min_days,
                                                  ),
                                              })
                                            : '',
                                    })}
                                </div>
                            ) : district ? (
                                <div className="rounded-md bg-warning-subtle px-3 py-2 text-body-sm text-warning-text">
                                    {t('commerce.orders.no_zone')}
                                </div>
                            ) : null}
                            {props.prefill.conversation_id ? (
                                <p className="text-caption text-tertiary">
                                    {t('commerce.orders.linked_chat', {
                                        channel: t(
                                            `commerce.source.${props.prefill.channel ?? 'chat'}`,
                                        ),
                                    })}
                                </p>
                            ) : null}
                        </Card>

                        <Card elevation="xs">
                            <CardHeader>
                                <CardTitle className="flex-1">
                                    {t('commerce.orders.products')}
                                </CardTitle>
                            </CardHeader>
                            <VariantPicker
                                onPick={(v) =>
                                    setLines((prev) => {
                                        const hit = prev.find(
                                            (l) => l.variant_id === v.id,
                                        );

                                        if (hit) {
                                            return prev.map((l) =>
                                                l.variant_id === v.id
                                                    ? {
                                                          ...l,
                                                          quantity:
                                                              l.quantity + 1,
                                                      }
                                                    : l,
                                            );
                                        }

                                        return [
                                            ...prev,
                                            {
                                                variant_id: v.id,
                                                quantity: 1,
                                                name: v.product?.name ?? '',
                                                title: v.title,
                                                image:
                                                    v.product?.image_url ??
                                                    null,
                                                price: v.price_minor,
                                                available: v.track_stock
                                                    ? v.available
                                                    : null,
                                            },
                                        ];
                                    })
                                }
                            />
                            {lines.length === 0 ? (
                                <p className="rounded-md border border-dashed border-default px-4 py-6 text-center text-body-sm text-tertiary">
                                    {t('commerce.orders.no_items')}
                                </p>
                            ) : (
                                <ul className="divide-y divide-subtle">
                                    {lines.map((l, i) => {
                                        const issue = issues.get(l.variant_id);

                                        return (
                                            <li
                                                key={l.variant_id || i}
                                                className="flex flex-wrap items-center gap-3 py-3"
                                            >
                                                <ProductThumb
                                                    url={l.image}
                                                    seed={l.name}
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <div className="truncate text-label text-primary">
                                                        {l.name}
                                                    </div>
                                                    <div className="text-caption text-secondary">
                                                        {l.title}
                                                    </div>
                                                    {issue ? (
                                                        <div className="text-caption text-danger-text">
                                                            {t(
                                                                'commerce.orders.only_available',
                                                                {
                                                                    count: formatNumber(
                                                                        issue.available,
                                                                    ),
                                                                },
                                                            )}
                                                        </div>
                                                    ) : null}
                                                    {errors[
                                                        `items.${i}.variant_id`
                                                    ] ? (
                                                        <div className="text-caption text-danger-text">
                                                            {
                                                                errors[
                                                                    `items.${i}.variant_id`
                                                                ]
                                                            }
                                                        </div>
                                                    ) : null}
                                                </div>
                                                <QtyStepper
                                                    value={l.quantity}
                                                    min={1}
                                                    label={t(
                                                        'commerce.orders.quantity',
                                                    )}
                                                    onChange={(q) =>
                                                        setLines((p) =>
                                                            p.map((x, j) =>
                                                                j === i
                                                                    ? {
                                                                          ...x,
                                                                          quantity:
                                                                              q,
                                                                      }
                                                                    : x,
                                                            ),
                                                        )
                                                    }
                                                />
                                                <span className="w-20 text-end text-label text-primary tabular">
                                                    {formatBDT(
                                                        l.price * l.quantity,
                                                    )}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setLines((p) =>
                                                            p.filter(
                                                                (_, j) =>
                                                                    j !== i,
                                                            ),
                                                        )
                                                    }
                                                    className="flex size-8 items-center justify-center rounded-md text-secondary hover:bg-hover hover:text-danger-text"
                                                    aria-label={t(
                                                        'core.common.remove',
                                                    )}
                                                >
                                                    <Trash2 className="size-4" />
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </Card>

                        <Card elevation="xs">
                            <CardTitle>{t('commerce.orders.notes')}</CardTitle>
                            <Field
                                label={t('commerce.orders.customer_note')}
                                error={errors.note}
                            >
                                <Textarea
                                    value={note}
                                    onChange={(e) => setNote(e.target.value)}
                                    rows={2}
                                    maxLength={1000}
                                />
                            </Field>
                            <Field
                                label={t('commerce.orders.internal_note_label')}
                                error={errors.internal_note}
                            >
                                <Textarea
                                    value={internal}
                                    onChange={(e) =>
                                        setInternal(e.target.value)
                                    }
                                    rows={3}
                                    maxLength={1000}
                                />
                            </Field>
                        </Card>
                    </div>

                    <div className="flex flex-col gap-6">
                        <Card elevation="xs" className="lg:sticky lg:top-20">
                            <CardTitle>
                                {t('commerce.orders.summary')}
                            </CardTitle>
                            <dl className="flex flex-col gap-2 text-body-sm">
                                <div className="flex justify-between text-secondary">
                                    <dt>
                                        {t('commerce.orders.subtotal_items', {
                                            count: formatNumber(itemCount),
                                        })}
                                    </dt>
                                    <dd className="text-primary tabular">
                                        {formatBDT(quote?.subtotal_minor ?? 0)}
                                    </dd>
                                </div>
                                <div className="flex justify-between gap-3 text-secondary">
                                    <dt className="truncate">
                                        {t('commerce.orders.delivery_charge')}
                                        {zone ? ` · ${zone.name}` : ''}
                                    </dt>
                                    <dd className="shrink-0 text-primary tabular">
                                        {quote &&
                                        quote.delivery_charge_minor === 0 &&
                                        zone ? (
                                            <Badge tone="success" size="sm">
                                                {t('commerce.orders.free')}
                                            </Badge>
                                        ) : (
                                            formatBDT(
                                                quote?.delivery_charge_minor ??
                                                    0,
                                            )
                                        )}
                                    </dd>
                                </div>
                                <div className="flex justify-between text-success-text">
                                    <dt>{t('commerce.orders.discount')}</dt>
                                    <dd className="tabular">
                                        −{formatBDT(quote?.discount_minor ?? 0)}
                                    </dd>
                                </div>
                                <div className="mt-1 flex items-center justify-between border-t border-subtle pt-3 text-h3 text-primary">
                                    <dt>{t('commerce.orders.total_cod')}</dt>
                                    <dd className="tabular">
                                        {formatBDT(quote?.total_minor ?? 0)}
                                    </dd>
                                </div>
                            </dl>
                            <Field
                                label={t('commerce.orders.discount_amount')}
                                error={errors.discount_minor}
                            >
                                <MoneyInput
                                    value={discount}
                                    onChange={setDiscount}
                                    placeholder="0"
                                />
                            </Field>
                            {props.settings &&
                            unwrap(props.settings)
                                .free_delivery_threshold_minor ? (
                                <p className="text-caption text-tertiary">
                                    {t('commerce.orders.free_over', {
                                        amount: formatBDT(
                                            unwrap(props.settings)
                                                .free_delivery_threshold_minor ??
                                                0,
                                        ),
                                    })}
                                </p>
                            ) : null}
                        </Card>
                    </div>
                </div>
            </div>
        </>
    );
}

function VariantPicker({ onPick }: { onPick: (v: Variant) => void }) {
    const t = useT();
    const [q, setQ] = React.useState('');
    const [open, setOpen] = React.useState(false);
    const [results, setResults] = React.useState<Variant[]>([]);
    const [active, setActive] = React.useState(0);
    const box = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        if (!open) {
            return;
        }

        const ctrl = new AbortController();
        const id = setTimeout(() => {
            http<{ data: Variant[] }>(searchVariants({ query: { q } }).url, {
                signal: ctrl.signal,
            })
                .then((r) => {
                    setResults(r.data);
                    setActive(0);
                })
                .catch(() => undefined);
        }, 200);

        return () => {
            clearTimeout(id);
            ctrl.abort();
        };
    }, [q, open]);

    React.useEffect(() => {
        const close = (e: MouseEvent) => {
            if (box.current && !box.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', close);

        return () => document.removeEventListener('mousedown', close);
    }, []);

    const pick = (v: Variant) => {
        onPick(v);
        setQ('');
        setOpen(false);
    };

    return (
        <div ref={box} className="relative">
            <Input
                leadingIcon={<Search />}
                value={q}
                placeholder={t('commerce.orders.search_products')}
                aria-label={t('commerce.orders.search_products')}
                role="combobox"
                aria-expanded={open}
                onFocus={() => setOpen(true)}
                onChange={(e) => {
                    setQ(e.target.value);
                    setOpen(true);
                }}
                onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setActive((a) => Math.min(results.length - 1, a + 1));
                    } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setActive((a) => Math.max(0, a - 1));
                    } else if (e.key === 'Enter' && results[active]) {
                        e.preventDefault();
                        pick(results[active]);
                    } else if (e.key === 'Escape') {
                        setOpen(false);
                    }
                }}
                trailing={<Plus className="text-tertiary" />}
            />
            {open && results.length > 0 ? (
                <ul
                    role="listbox"
                    className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-md border border-default bg-surface p-1 shadow-lg"
                >
                    {results.map((v, i) => {
                        const out = v.track_stock && v.available <= 0;

                        return (
                            <li
                                key={v.id}
                                role="option"
                                aria-selected={i === active}
                            >
                                <button
                                    type="button"
                                    onMouseEnter={() => setActive(i)}
                                    onClick={() => pick(v)}
                                    className={`flex w-full items-center gap-3 rounded-sm px-3 py-2 text-start ${i === active ? 'bg-hover' : ''}`}
                                >
                                    <ProductThumb
                                        url={v.product?.image_url}
                                        seed={v.product?.name}
                                        size="sm"
                                    />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-label text-primary">
                                            {v.product?.name}
                                        </span>
                                        <span className="block text-caption text-secondary">
                                            {v.title}
                                        </span>
                                    </span>
                                    <span className="text-label text-primary tabular">
                                        {formatBDT(v.price_minor)}
                                    </span>
                                    {v.track_stock ? (
                                        <Badge
                                            size="sm"
                                            tone={
                                                out
                                                    ? 'danger'
                                                    : v.available <= 3
                                                      ? 'warning'
                                                      : 'success'
                                            }
                                        >
                                            {out
                                                ? t('commerce.stock.out')
                                                : t('commerce.orders.stock_n', {
                                                      count: formatNumber(
                                                          v.available,
                                                      ),
                                                  })}
                                        </Badge>
                                    ) : null}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            ) : null}
        </div>
    );
}

OrderForm.layout = (props: Props) => ({
    breadcrumbs: [
        { label: translate('commerce.nav.orders_products') },
        { label: translate('commerce.nav.orders'), href: index().url },
        {
            label: props.order
                ? unwrap(props.order).display_number
                : translate('commerce.orders.new'),
        },
    ],
    content: 'wide',
});
