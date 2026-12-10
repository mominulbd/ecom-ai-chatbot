"use client";

import { BdPhone, type DistrictCode, type Order, type OrderQuoteResponse } from "@ecom/contracts";
import { AlertTriangle, ClipboardPlus, ImageOff, Minus, Package, Plus, ReceiptText, Save, Trash2, Truck, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useFormat } from "@/hooks/use-format";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import { useApiMutation, useApiQuery, useInvalidate } from "@/lib/query";
import { cn } from "@/lib/utils";
import { newIdempotencyKey } from "./commerce-utils";
import { DistrictSelect } from "./district-select";
import { MoneyInput } from "./money-input";
import { ProductPicker, type PickedVariant } from "./product-picker";

interface Line {
  variantId: string;
  productName: string;
  variantTitle: string | null;
  sku: string | null;
  imageUrl: string | null;
  unitPriceMinor: number;
  quantity: number;
}

const AUTO = "auto";

function linesFromOrder(order: Order): Line[] {
  return order.items
    .filter((i) => i.variantId)
    .map((i) => ({
      variantId: i.variantId!,
      productName: i.productName,
      variantTitle: i.variantTitle,
      sku: i.sku,
      imageUrl: i.imageUrl,
      unitPriceMinor: i.unitPriceMinor,
      quantity: i.quantity,
    }));
}

export interface OrderFormProps {
  /** Edit an existing (draft/confirmed) order. */
  order?: Order;
  /** Prefill for orders started from the inbox. */
  conversationId?: string;
  contactId?: string;
  onDone?: (saved?: Order) => void;
}

/** Manual COD order: customer, items (server-priced), delivery zone/charge, discount. Also used to edit orders. */
export function OrderForm({ order, conversationId, contactId, onDone }: OrderFormProps) {
  const t = useTranslations("orders.form");
  const fmt = useFormat();
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const invalidate = useInvalidate();
  const isEdit = Boolean(order);

  const [name, setName] = React.useState(order?.customer.name ?? "");
  const [phone, setPhone] = React.useState(order?.customer.phone ?? "");
  const [address, setAddress] = React.useState(order?.customer.address ?? "");
  const [district, setDistrict] = React.useState<string | null>(order?.customer.district ?? null);
  const [area, setArea] = React.useState(order?.customer.area ?? "");
  const [lines, setLines] = React.useState<Line[]>(order ? linesFromOrder(order) : []);
  const [zoneId, setZoneId] = React.useState<string>(order?.deliveryZone?.id ?? AUTO);
  const [customCharge, setCustomCharge] = React.useState(false);
  const [chargeMinor, setChargeMinor] = React.useState<number | null>(order?.totals.deliveryChargeMinor ?? null);
  const [discountMinor, setDiscountMinor] = React.useState<number | null>(order?.totals.discountMinor || null);
  const [discountValid, setDiscountValid] = React.useState(true);
  const [note, setNote] = React.useState(order?.note ?? "");
  const [internalNote, setInternalNote] = React.useState(order?.internalNote ?? "");
  const [status, setStatus] = React.useState<"confirmed" | "draft">("confirmed");
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);
  const [quote, setQuote] = React.useState<OrderQuoteResponse | null>(null);
  const [quoteError, setQuoteError] = React.useState<unknown>(null);
  const [quoting, setQuoting] = React.useState(false);
  const idempotencyKey = React.useRef(newIdempotencyKey());
  const chargeChecked = React.useRef(false);

  const zones = useApiQuery("listDeliveryZones");
  const create = useApiMutation("createOrder");
  const update = useApiMutation("updateOrder");
  const saving = create.isPending || update.isPending;

  // Prefill customer details from the contact (orders started from the inbox).
  const contact = useApiQuery("getContact", { params: { contactId: contactId ?? "" } }, { enabled: Boolean(contactId) && !order });
  React.useEffect(() => {
    if (!contact.data) return;
    setName((v) => v || contact.data.name);
    setPhone((v) => v || (contact.data.phone ?? ""));
    setAddress((v) => v || (contact.data.address ?? ""));
    setDistrict((v) => v ?? contact.data.district);
  }, [contact.data]);

  /* ---------------------------------- quote --------------------------------- */

  const quoteKey = JSON.stringify({ lines: lines.map((l) => [l.variantId, l.quantity]), district, zoneId, discountMinor });
  React.useEffect(() => {
    if (!lines.length) {
      setQuote(null);
      setQuoteError(null);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setQuoting(true);
      api
        .call("quoteOrder", {
          body: {
            items: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
            ...(zoneId !== AUTO ? { deliveryZoneId: zoneId } : district ? { district: district as DistrictCode } : {}),
            discountMinor: discountValid ? (discountMinor ?? 0) : 0,
          },
          signal: ctrl.signal,
        })
        .then((res) => {
          setQuote(res);
          setQuoteError(null);
          // Keep a previously customised delivery charge when editing.
          if (order && !chargeChecked.current) {
            chargeChecked.current = true;
            if (res.deliveryChargeMinor !== order.totals.deliveryChargeMinor) {
              setCustomCharge(true);
              setChargeMinor(order.totals.deliveryChargeMinor);
            }
          }
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setQuoteError(err);
        })
        .finally(() => setQuoting(false));
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- quoteKey captures the inputs
  }, [quoteKey, discountValid]);

  /* -------------------------------- derived --------------------------------- */

  const phoneParsed = BdPhone.safeParse(phone);
  const errors = {
    name: !name.trim() ? t("errors.nameRequired") : undefined,
    phone: !phoneParsed.success ? t("errors.phoneInvalid") : undefined,
    address: address.trim().length < 3 ? t("errors.addressRequired") : undefined,
    district: !district && zoneId === AUTO && !customCharge ? t("errors.districtRequired") : undefined,
    items: !lines.length ? t("errors.itemsRequired") : undefined,
    charge: customCharge && chargeMinor === null ? t("errors.chargeRequired") : undefined,
    discount: !discountValid ? t("errors.discountInvalid") : undefined,
  };
  const valid = Object.values(errors).every((e) => !e);
  const show = (e?: string) => (submitted ? e : undefined);

  const subtotal = quote?.subtotalMinor ?? lines.reduce((s, l) => s + l.unitPriceMinor * l.quantity, 0);
  const delivery = customCharge ? (chargeMinor ?? 0) : (quote?.deliveryChargeMinor ?? 0);
  const discount = discountValid ? (discountMinor ?? 0) : 0;
  const total = subtotal + delivery - discount;
  const stockIssues = quote?.stockIssues ?? [];

  const addVariant = (v: PickedVariant) => {
    setLines((ls) => {
      const existing = ls.find((l) => l.variantId === v.variantId);
      if (existing) return ls.map((l) => (l.variantId === v.variantId ? { ...l, quantity: Math.min(999, l.quantity + 1) } : l));
      return [
        ...ls,
        {
          variantId: v.variantId,
          productName: v.productName,
          variantTitle: v.variantTitle,
          sku: v.sku,
          imageUrl: v.imageUrl,
          unitPriceMinor: v.priceMinor,
          quantity: 1,
        },
      ];
    });
    toast.success(t("added", { name: v.variantTitle ? `${v.productName} (${v.variantTitle})` : v.productName }));
  };
  const setQty = (variantId: string, quantity: number) =>
    setLines((ls) => ls.map((l) => (l.variantId === variantId ? { ...l, quantity: Math.max(1, Math.min(999, quantity)) } : l)));

  /* --------------------------------- submit --------------------------------- */

  const submit = async () => {
    setSubmitted(true);
    if (!valid || !phoneParsed.success) return;
    const items = lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity }));
    const customer = {
      name: name.trim(),
      phone: phoneParsed.data,
      address: address.trim(),
      ...(district ? { district: district as DistrictCode } : {}),
      ...(area.trim() ? { area: area.trim() } : {}),
    };
    try {
      if (order) {
        const saved = await update.mutateAsync({
          params: { orderId: order.id },
          body: {
            customer: { ...customer, area: area.trim() },
            items,
            deliveryZoneId: zoneId === AUTO ? null : zoneId,
            ...(customCharge && chargeMinor !== null ? { deliveryChargeMinor: chargeMinor } : {}),
            discountMinor: discountMinor ?? 0,
            note: note.trim() || null,
            internalNote: internalNote.trim() || null,
          },
        });
        await invalidate("listOrders", "orderCounts", "listProducts");
        toast.success(t("updated"));
        onDone?.(saved);
        return;
      }
      const created = await create.mutateAsync({
        body: {
          customer: { ...customer, ...(contactId ? { contactId } : {}) },
          items,
          ...(zoneId !== AUTO ? { deliveryZoneId: zoneId } : {}),
          ...(customCharge && chargeMinor !== null ? { deliveryChargeMinor: chargeMinor } : {}),
          discountMinor: discountMinor ?? 0,
          ...(note.trim() ? { note: note.trim() } : {}),
          ...(internalNote.trim() ? { internalNote: internalNote.trim() } : {}),
          ...(conversationId ? { conversationId } : {}),
          status,
        },
        idempotencyKey: idempotencyKey.current,
      });
      await invalidate("listOrders", "orderCounts", "listProducts");
      toast.success(t("created", { number: String(created.number) }));
      router.push(`/orders/${created.id}`);
    } catch (err) {
      if (!(err instanceof ApiError && err.kind === "validation")) idempotencyKey.current = newIdempotencyKey();
      toast.error(isEdit ? t("updateFailed") : t("createFailed"), { description: errorMessage(err) });
    }
  };

  const activeZones = zones.data?.items.filter((z) => z.isActive) ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[{ label: t("breadcrumb"), href: "/orders" }, ...(order ? [{ label: `#${order.number}`, href: `/orders/${order.id}` }] : []), { label: isEdit ? t("editTitle") : t("newTitle") }]}
        icon={<ClipboardPlus />}
        title={isEdit ? t("editTitle") : t("newTitle")}
        description={isEdit ? t("editDescription") : t("newDescription")}
        actions={
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => (onDone ? onDone() : router.push("/orders"))}>
              {t("cancel")}
            </Button>
            <Button size="sm" leftIcon={<Save />} loading={saving} onClick={() => void submit()}>
              {isEdit ? t("saveChanges") : t("createOrder")}
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader icon={<User />} title={t("customerTitle")} description={t("customerDescription")} />
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label={t("name")} required error={show(errors.name)}>
                <Input value={name} maxLength={120} autoComplete="off" onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label={t("phone")} required error={show(errors.phone)} hint={t("phoneHint")}>
                <Input
                  value={phone}
                  inputMode="tel"
                  placeholder="01XXXXXXXXX"
                  className="font-mono"
                  autoComplete="off"
                  onChange={(e) => setPhone(e.target.value)}
                  onBlur={() => phoneParsed.success && setPhone(phoneParsed.data)}
                />
              </Field>
              <Field label={t("address")} required error={show(errors.address)} className="sm:col-span-2">
                <Textarea value={address} rows={2} autoResize maxLength={500} placeholder={t("addressPlaceholder")} onChange={(e) => setAddress(e.target.value)} />
              </Field>
              <Field label={t("district")} required={zoneId === AUTO && !customCharge} error={show(errors.district)}>
                {(ids) => <DistrictSelect {...ids} value={district} onValueChange={setDistrict} invalid={Boolean(show(errors.district))} />}
              </Field>
              <Field label={t("area")} hint={t("areaHint")}>
                <Input value={area} maxLength={120} onChange={(e) => setArea(e.target.value)} />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              icon={<Package />}
              title={t("itemsTitle")}
              description={t("itemsDescription")}
              actions={
                <Button variant="secondary" size="sm" leftIcon={<Plus />} onClick={() => setPickerOpen(true)}>
                  {t("addItem")}
                </Button>
              }
            />
            <CardContent className="flex flex-col gap-3">
              {lines.length === 0 ? (
                <EmptyState
                  size="sm"
                  icon={<Package />}
                  title={t("noItems")}
                  description={show(errors.items) ?? t("noItemsHint")}
                  actions={
                    <Button size="sm" leftIcon={<Plus />} onClick={() => setPickerOpen(true)}>
                      {t("addItem")}
                    </Button>
                  }
                />
              ) : (
                <ul className="flex flex-col divide-y divide-line-subtle rounded-lg border border-line">
                  {lines.map((l) => {
                    const issue = stockIssues.find((s) => s.variantId === l.variantId);
                    const priced = quote?.items.find((i) => i.variantId === l.variantId);
                    return (
                      <li key={l.variantId} className={cn("flex flex-wrap items-center gap-3 px-3 py-2.5", issue && "bg-warning-subtle/50")}>
                        <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-subtle text-fg-tertiary">
                          {l.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element -- R2/CDN URLs
                            <img src={l.imageUrl} alt="" className="size-full object-cover" />
                          ) : (
                            <ImageOff className="size-4" />
                          )}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-sm font-medium">{l.productName}</span>
                          <span className="flex flex-wrap gap-x-2 text-xs text-fg-tertiary">
                            {l.variantTitle ? <span>{l.variantTitle}</span> : null}
                            {l.sku ? <span className="font-mono">{l.sku}</span> : null}
                            <span className="tabular">{fmt.bdt(priced?.unitPriceMinor ?? l.unitPriceMinor)}</span>
                          </span>
                          {issue ? (
                            <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-warning-text">
                              <AlertTriangle className="size-3" />
                              {t("stockIssue", { available: fmt.number(issue.available) })}
                            </span>
                          ) : null}
                        </span>
                        <div className="flex items-center rounded-md border border-line">
                          <IconButton size="sm" variant="ghost" tooltip={false} label={t("decrease")} icon={<Minus />} disabled={l.quantity <= 1} onClick={() => setQty(l.variantId, l.quantity - 1)} />
                          <span className="w-9 text-center text-sm tabular" aria-live="polite">
                            {fmt.number(l.quantity)}
                          </span>
                          <IconButton size="sm" variant="ghost" tooltip={false} label={t("increase")} icon={<Plus />} onClick={() => setQty(l.variantId, l.quantity + 1)} />
                        </div>
                        <span className="w-24 text-end text-sm font-semibold tabular">{fmt.bdt((priced?.unitPriceMinor ?? l.unitPriceMinor) * l.quantity)}</span>
                        <IconButton size="sm" variant="danger" label={t("removeItem")} icon={<Trash2 />} onClick={() => setLines((ls) => ls.filter((x) => x.variantId !== l.variantId))} />
                      </li>
                    );
                  })}
                </ul>
              )}
              {stockIssues.length && status === "confirmed" ? <Alert tone="warning">{isEdit ? t("stockWarningEdit") : t("stockWarning")}</Alert> : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader title={t("notesTitle")} />
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label={t("note")} hint={t("noteHint")}>
                <Textarea value={note} rows={3} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <Field label={t("internalNote")} hint={t("internalNoteHint")}>
                <Textarea value={internalNote} rows={3} maxLength={1000} onChange={(e) => setInternalNote(e.target.value)} />
              </Field>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-6 lg:sticky lg:top-20 lg:h-fit">
          <Card>
            <CardHeader icon={<Truck />} title={t("deliveryTitle")} />
            <CardContent className="flex flex-col gap-4">
              <Field label={t("zone")} hint={zoneId === AUTO ? t("zoneAutoHint") : undefined}>
                {zones.isPending ? (
                  <Skeleton className="h-10 w-full" />
                ) : (
                  <Select value={zoneId} onValueChange={setZoneId}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={AUTO}>{t("zoneAuto")}</SelectItem>
                      {activeZones.map((z) => (
                        <SelectItem key={z.id} value={z.id}>
                          {z.name} · {fmt.bdt(z.chargeMinor)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
              <Switch checked={customCharge} onCheckedChange={setCustomCharge} label={t("customCharge")} description={t("customChargeHint")} />
              {customCharge ? (
                <Field label={t("charge")} error={show(errors.charge)}>
                  <MoneyInput value={chargeMinor} onValueChange={(m) => setChargeMinor(m)} />
                </Field>
              ) : null}
              <Field label={t("discount")} error={errors.discount}>
                <MoneyInput
                  value={discountMinor}
                  onValueChange={(m, ok) => {
                    setDiscountMinor(m);
                    setDiscountValid(ok);
                  }}
                />
              </Field>
              {!isEdit ? (
                <Field label={t("statusLabel")}>
                  <SegmentedControl
                    label={t("statusLabel")}
                    value={status}
                    onValueChange={setStatus}
                    className="w-full"
                    options={[
                      { value: "confirmed", label: t("statusConfirmed") },
                      { value: "draft", label: t("statusDraft") },
                    ]}
                  />
                </Field>
              ) : null}
            </CardContent>
          </Card>

          <Card tint="brand">
            <CardHeader icon={<ReceiptText />} title={t("summaryTitle")} />
            <CardContent>
              <dl className={cn("flex flex-col gap-2 text-13 transition-opacity", quoting && "opacity-60")}>
                <div className="flex justify-between">
                  <dt className="text-fg-secondary">{t("subtotal")}</dt>
                  <dd className="tabular">{fmt.bdt(subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-fg-secondary">
                    {t("deliveryCharge")}
                    {!customCharge && quote?.deliveryZone ? <span className="ms-1 text-fg-tertiary">({quote.deliveryZone.name})</span> : null}
                  </dt>
                  <dd className="tabular">{fmt.bdt(delivery)}</dd>
                </div>
                {discount > 0 ? (
                  <div className="flex justify-between">
                    <dt className="text-fg-secondary">{t("discount")}</dt>
                    <dd className="tabular text-success-text">− {fmt.bdt(discount)}</dd>
                  </div>
                ) : null}
                <div className="mt-1 flex items-center justify-between border-t border-line pt-3">
                  <dt className="text-sm font-semibold">{t("codTotal")}</dt>
                  <dd className="text-xl font-bold tabular">{fmt.bdt(Math.max(0, total))}</dd>
                </div>
              </dl>
              {quoteError ? (
                <Alert tone="danger" className="mt-3">
                  {errorMessage(quoteError)}
                </Alert>
              ) : null}
              <Button block className="mt-4" leftIcon={<Save />} loading={saving} onClick={() => void submit()}>
                {isEdit ? t("saveChanges") : status === "draft" ? t("saveDraft") : t("createOrder")}
              </Button>
              {submitted && !valid ? <p className="mt-2 text-center text-xs text-danger-text">{t("fixErrors")}</p> : null}
            </CardContent>
          </Card>
        </div>
      </div>

      <ProductPicker open={pickerOpen} onOpenChange={setPickerOpen} onPick={addVariant} />
    </div>
  );
}
