"use client";

import { ORDER_STATUS_TRANSITIONS, type Order, type OrderEvent, type OrderStatus } from "@ecom/contracts";
import {
  Ban,
  Bot,
  Check,
  ChevronDown,
  CircleDot,
  Copy,
  ExternalLink,
  ImageOff,
  MapPin,
  MessageSquareText,
  Package,
  PackageCheck,
  Pencil,
  Phone,
  Printer,
  ReceiptText,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  StickyNote,
  Truck,
  User,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useErrorMessage } from "@/hooks/use-api-error";
import { useFormat, type Formatter } from "@/hooks/use-format";
import { ApiError } from "@/lib/api-error";
import { useApiMutation, useApiQuery, useInvalidate, useSetApiData } from "@/lib/query";
import { cn } from "@/lib/utils";
import { districtName, PRIMARY_NEXT } from "./commerce-utils";
import { OrderForm } from "./order-form";
import { OrderStatusBadge } from "./order-status-badge";
import { SourceMark } from "./orders-view";

const STATUS_ICON: Record<OrderStatus, React.ReactNode> = {
  draft: <Sparkles />,
  confirmed: <Check />,
  packed: <Package />,
  shipped: <Truck />,
  delivered: <PackageCheck />,
  cancelled: <Ban />,
  returned: <RotateCcw />,
};

const CANCEL_REASONS = ["customerRequest", "noResponse", "fakeOrder", "outOfStock", "duplicate"] as const;

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-9 w-56" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="p-5">
          <SkeletonText lines={6} />
        </Card>
        <Card className="p-5">
          <SkeletonText lines={5} />
        </Card>
      </div>
    </div>
  );
}

function Timeline({ events, fmt }: { events: OrderEvent[]; fmt: Formatter }) {
  const t = useTranslations("orders.detail");
  const ts = useTranslations("orders.status");
  return (
    <ol className="relative flex flex-col gap-4 ps-1">
      {[...events].reverse().map((e, i) => (
        <li key={e.id} className="relative flex gap-3">
          {i < events.length - 1 ? <span aria-hidden className="absolute start-[13px] top-7 h-[calc(100%-4px)] w-px bg-line" /> : null}
          <span
            className={cn(
              "relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border [&_svg]:size-3.5",
              i === 0 ? "border-brand/30 bg-brand-subtle text-brand-text" : "border-line bg-surface text-fg-tertiary",
            )}
          >
            {STATUS_ICON[e.toStatus]}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5 pb-1">
            <span className="text-13 font-medium text-fg">{e.fromStatus ? t("eventChanged", { status: ts(e.toStatus) }) : t("eventCreated", { status: ts(e.toStatus) })}</span>
            <span className="text-xs text-fg-tertiary">
              {e.actorType === "ai" ? (
                <span className="inline-flex items-center gap-1 text-ai-text">
                  <Bot className="size-3" />
                  {t("actorAi")}
                </span>
              ) : e.actorType === "system" ? (
                t("actorSystem")
              ) : e.actorType === "platform_admin" ? (
                t("actorSupport")
              ) : (
                (e.actor?.name ?? t("actorUnknown"))
              )}
              {" · "}
              {fmt.dateTime(e.createdAt)}
            </span>
            {e.note ? <p className="mt-1 rounded-md bg-subtle px-2.5 py-1.5 text-13 text-fg-secondary">{e.note}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function OrderDetail({ orderId }: { orderId: string }) {
  const t = useTranslations("orders.detail");
  const ts = useTranslations("orders.status");
  const ta = useTranslations("orders.actions");
  const fmt = useFormat();
  const errorMessage = useErrorMessage();
  const invalidate = useInvalidate();
  const setData = useSetApiData();
  const q = useApiQuery("getOrder", { params: { orderId } });
  const changeStatus = useApiMutation("updateOrderStatus");
  const update = useApiMutation("updateOrder");

  const [editing, setEditing] = React.useState(false);
  const [pending, setPending] = React.useState<OrderStatus | null>(null);
  const [note, setNote] = React.useState("");
  const [cancelReason, setCancelReason] = React.useState("");
  const [internalNote, setInternalNote] = React.useState<string | null>(null);

  if (q.isPending) return <DetailSkeleton />;
  if (q.isError)
    return (
      <ErrorState
        error={q.error}
        onRetry={() => void q.refetch()}
        retrying={q.isFetching}
        actions={
          <Link href="/orders" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            {t("backToList")}
          </Link>
        }
      />
    );
  const order: Order = q.data;

  if (editing) {
    return (
      <OrderForm
        order={order}
        onDone={(saved) => {
          if (saved) setData("getOrder", { params: { orderId } }, () => saved);
          setEditing(false);
        }}
      />
    );
  }

  const allowed = ORDER_STATUS_TRANSITIONS[order.status];
  const primary = PRIMARY_NEXT[order.status];
  const secondary = allowed.filter((s) => s !== primary);
  const editable = order.status === "draft" || order.status === "confirmed";

  const apply = async (status: OrderStatus, extra: { note?: string; cancelReason?: string } = {}) => {
    try {
      const saved = await changeStatus.mutateAsync({ params: { orderId }, body: { status, ...extra } });
      setData("getOrder", { params: { orderId } }, () => saved);
      await invalidate("listOrders", "orderCounts", "listProducts");
      toast.success(t("statusChanged", { status: ts(status) }));
      setPending(null);
      setNote("");
      setCancelReason("");
    } catch (err) {
      if (err instanceof ApiError && err.code === "INSUFFICIENT_STOCK") {
        const items = (err.details?.["items"] as Array<{ variantId: string; requested: number; available: number }> | undefined) ?? [];
        const names = items
          .map((i) => {
            const line = order.items.find((l) => l.variantId === i.variantId);
            return line ? `${line.productName}${line.variantTitle ? ` (${line.variantTitle})` : ""}: ${fmt.number(i.available)}/${fmt.number(i.requested)}` : null;
          })
          .filter(Boolean)
          .join(", ");
        toast.error(t("insufficientStock"), { description: names || errorMessage(err) });
      } else {
        toast.error(t("statusFailed"), { description: errorMessage(err) });
      }
    }
  };

  const request = (status: OrderStatus) => {
    if (status === "cancelled" || status === "returned") setPending(status);
    else void apply(status);
  };

  const saveInternalNote = async () => {
    if (internalNote === null) return;
    try {
      const saved = await update.mutateAsync({ params: { orderId }, body: { internalNote: internalNote.trim() || null } });
      setData("getOrder", { params: { orderId } }, () => saved);
      setInternalNote(null);
      toast.success(t("noteSaved"));
    } catch (err) {
      toast.error(t("noteFailed"), { description: errorMessage(err) });
    }
  };

  const copyPhone = async () => {
    await navigator.clipboard.writeText(order.customer.phone);
    toast.success(t("phoneCopied"));
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[{ label: t("breadcrumb"), href: "/orders" }, { label: `#${order.number}` }]}
        icon={<ReceiptText />}
        title={
          <span className="flex items-center gap-2">
            {t("title")} <span className="font-mono">#{order.number}</span>
          </span>
        }
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={order.status} />
            {order.createdByType === "ai" ? (
              <Badge tone="ai" icon={<Sparkles />}>
                {t("byAi")}
              </Badge>
            ) : null}
            <span className="text-13 text-fg-tertiary">{fmt.dateTime(order.createdAt)}</span>
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/orders/${order.id}/invoice`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
              <Printer />
              {t("invoice")}
            </Link>
            {editable ? (
              <Button variant="secondary" size="sm" leftIcon={<Pencil />} onClick={() => setEditing(true)}>
                {t("edit")}
              </Button>
            ) : null}
            {secondary.length ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="secondary" size="sm" rightIcon={<ChevronDown />}>
                    {t("moreActions")}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {secondary.map((s) => (
                    <DropdownMenuItem key={s} onSelect={() => request(s)} className={cn((s === "cancelled" || s === "returned") && "text-danger-text")}>
                      {STATUS_ICON[s]}
                      {ta(s)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
            {primary ? (
              <Button size="sm" leftIcon={STATUS_ICON[primary]} loading={changeStatus.isPending && changeStatus.variables?.body.status === primary} onClick={() => request(primary)}>
                {ta(primary)}
              </Button>
            ) : null}
          </div>
        }
      />

      {order.status === "draft" ? (
        <Alert
          tone={order.createdByType === "ai" ? "ai" : "info"}
          title={order.createdByType === "ai" ? t("aiDraftTitle") : t("draftTitle")}
          action={
            <Button size="sm" variant={order.createdByType === "ai" ? "ai" : "primary"} leftIcon={<Check />} loading={changeStatus.isPending} onClick={() => void apply("confirmed")}>
              {ta("confirmed")}
            </Button>
          }
        >
          {order.createdByType === "ai" ? t("aiDraftBody") : t("draftBody")}
        </Alert>
      ) : null}
      {order.status === "cancelled" && order.cancelReason ? (
        <Alert tone="danger" icon={<Ban />} title={t("cancelledTitle")}>
          {order.cancelReason}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader icon={<Package />} title={t("itemsTitle")} description={t("itemsCount", { count: fmt.number(order.items.reduce((s, i) => s + i.quantity, 0)) })} />
            <CardContent className="flex flex-col gap-0 p-0">
              <ul className="divide-y divide-line-subtle">
                {order.items.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-subtle text-fg-tertiary">
                      {i.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- R2/CDN URLs
                        <img src={i.imageUrl} alt="" className="size-full object-cover" />
                      ) : (
                        <ImageOff className="size-4" />
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col">
                      {i.productId ? (
                        <Link href={`/products/${i.productId}`} className="truncate text-sm font-medium text-fg hover:text-fg-link">
                          {i.productName}
                        </Link>
                      ) : (
                        <span className="truncate text-sm font-medium">{i.productName}</span>
                      )}
                      <span className="flex flex-wrap items-center gap-x-2 text-xs text-fg-tertiary">
                        {i.variantTitle ? <span>{i.variantTitle}</span> : null}
                        {i.sku ? <span className="font-mono">{i.sku}</span> : null}
                      </span>
                    </div>
                    <span className="tabular text-13 text-fg-secondary">
                      {fmt.bdt(i.unitPriceMinor)} × {fmt.number(i.quantity)}
                    </span>
                    <span className="w-24 text-end tabular text-sm font-semibold">{fmt.bdt(i.lineTotalMinor)}</span>
                  </li>
                ))}
              </ul>
              <dl className="flex flex-col gap-2 border-t border-line bg-subtle/60 px-5 py-4 text-13">
                <div className="flex justify-between">
                  <dt className="text-fg-secondary">{t("subtotal")}</dt>
                  <dd className="tabular">{fmt.bdt(order.totals.subtotalMinor)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-fg-secondary">
                    {t("delivery")}
                    {order.deliveryZone ? <span className="ms-1 text-fg-tertiary">({order.deliveryZone.name})</span> : null}
                  </dt>
                  <dd className="tabular">{fmt.bdt(order.totals.deliveryChargeMinor)}</dd>
                </div>
                {order.totals.discountMinor > 0 ? (
                  <div className="flex justify-between">
                    <dt className="text-fg-secondary">{t("discount")}</dt>
                    <dd className="tabular text-success-text">− {fmt.bdt(order.totals.discountMinor)}</dd>
                  </div>
                ) : null}
                <div className="mt-1 flex items-center justify-between border-t border-line pt-3">
                  <dt className="text-sm font-semibold">{t("codTotal")}</dt>
                  <dd className="tabular text-lg font-bold text-fg">{fmt.bdt(order.totals.totalMinor)}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader icon={<StickyNote />} title={t("notesTitle")} />
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-fg-tertiary">{t("customerNote")}</span>
                <p className="whitespace-pre-wrap text-sm text-fg">{order.note || <span className="text-fg-tertiary">{t("noNote")}</span>}</p>
              </div>
              <Field label={t("internalNote")} hint={t("internalNoteHint")}>
                <Textarea
                  value={internalNote ?? order.internalNote ?? ""}
                  rows={3}
                  autoResize
                  maxLength={1000}
                  onChange={(e) => setInternalNote(e.target.value)}
                />
              </Field>
              {internalNote !== null && internalNote !== (order.internalNote ?? "") ? (
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setInternalNote(null)}>
                    {t("cancel")}
                  </Button>
                  <Button size="sm" loading={update.isPending} onClick={() => void saveInternalNote()}>
                    {t("saveNote")}
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader icon={<User />} title={t("customerTitle")} />
            <CardContent className="flex flex-col gap-3 text-sm">
              <span className="text-base font-semibold">{order.customer.name}</span>
              <div className="flex items-center gap-2">
                <Phone className="size-4 text-fg-tertiary" />
                <a href={`tel:${order.customer.phone}`} className="font-mono text-fg-link hover:underline">
                  {order.customer.phone}
                </a>
                <button type="button" onClick={() => void copyPhone()} aria-label={t("copyPhone")} className="rounded p-1 text-fg-tertiary hover:bg-hover hover:text-fg">
                  <Copy className="size-3.5" />
                </button>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 size-4 shrink-0 text-fg-tertiary" />
                <span className="text-fg-secondary">
                  {order.customer.address}
                  {order.customer.area ? `, ${order.customer.area}` : ""}
                  {order.customer.district ? `, ${districtName(order.customer.district, fmt.locale)}` : ""}
                </span>
              </div>
              {order.conversationId ? (
                <Link href={`/inbox?conversation=${order.conversationId}`} className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "mt-1 w-fit")}>
                  <MessageSquareText />
                  {t("openConversation")}
                  <ExternalLink className="size-3" />
                </Link>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader icon={<Wallet />} title={t("paymentTitle")} />
            <CardContent className="flex flex-col gap-2 text-13">
              <div className="flex justify-between">
                <span className="text-fg-secondary">{t("paymentMethod")}</span>
                <span className="font-medium">{t("cod")}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-fg-secondary">{t("paymentStatus")}</span>
                <Badge tone={order.paymentStatus === "paid" ? "success" : order.paymentStatus === "refunded" ? "danger" : "warning"} size="sm">
                  {t(`payment.${order.paymentStatus}`)}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-fg-secondary">{t("sourceLabel")}</span>
                <SourceMark source={order.source} />
              </div>
              {order.createdBy ? (
                <div className="flex justify-between">
                  <span className="text-fg-secondary">{t("createdBy")}</span>
                  <span>{order.createdBy.name}</span>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader icon={<CircleDot />} title={t("timelineTitle")} />
            <CardContent>
              <Timeline events={order.events} fmt={fmt} />
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={pending !== null} onOpenChange={(o) => !o && setPending(null)}>
        <DialogContent size="sm">
          <DialogHeader icon={pending === "cancelled" ? <Ban /> : <RotateCcw />}>
            <DialogTitle>{pending === "cancelled" ? t("cancelTitle", { number: String(order.number) }) : t("returnTitle", { number: String(order.number) })}</DialogTitle>
            <DialogDescription>{pending === "cancelled" ? t("cancelDescription") : t("returnDescription")}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-3">
            {pending === "cancelled" ? (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {CANCEL_REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setCancelReason(t(`cancelReasons.${r}`))}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-xs transition-colors",
                        cancelReason === t(`cancelReasons.${r}`) ? "border-brand bg-brand-subtle text-brand-text" : "border-line text-fg-secondary hover:bg-hover",
                      )}
                    >
                      {t(`cancelReasons.${r}`)}
                    </button>
                  ))}
                </div>
                <Field label={t("cancelReason")} required>
                  <Textarea value={cancelReason} maxLength={500} rows={3} onChange={(e) => setCancelReason(e.target.value)} />
                </Field>
              </>
            ) : (
              <Field label={t("returnNote")}>
                <Textarea value={note} maxLength={500} rows={3} onChange={(e) => setNote(e.target.value)} />
              </Field>
            )}
            {order.status !== "draft" ? (
              <Alert tone="info" icon={<ShieldAlert />}>
                {t("restockNote")}
              </Alert>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPending(null)}>
              {t("cancel")}
            </Button>
            <Button
              variant="danger"
              loading={changeStatus.isPending}
              disabled={pending === "cancelled" && !cancelReason.trim()}
              onClick={() =>
                pending &&
                void apply(pending, pending === "cancelled" ? { cancelReason: cancelReason.trim() } : note.trim() ? { note: note.trim() } : {})
              }
            >
              {pending ? ta(pending) : null}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
