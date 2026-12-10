"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button, buttonVariants } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { useFormat } from "@/hooks/use-format";
import { useApiQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { districtName } from "./commerce-utils";

/**
 * Printable invoice / packing slip (A4 / A5). Print CSS hides the app shell and prints only #ecom-invoice.
 * Order number, phone and SKUs stay Latin; amounts follow the UI language.
 */
export function InvoiceView({ orderId }: { orderId: string }) {
  const t = useTranslations("orders.invoice");
  const ts = useTranslations("orders.status");
  const fmt = useFormat();
  const { workspace } = useSession();
  const q = useApiQuery("getOrder", { params: { orderId } });

  if (q.isPending) {
    return (
      <div className="mx-auto w-full max-w-3xl rounded-xl border border-line bg-surface p-8">
        <Skeleton className="mb-6 h-8 w-48" />
        <SkeletonText lines={8} />
      </div>
    );
  }
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const o = q.data;

  return (
    <div className="flex flex-col gap-4">
      <style>{`
        @media print {
          @page { size: A4; margin: 14mm; }
          body * { visibility: hidden !important; }
          #ecom-invoice, #ecom-invoice * { visibility: visible !important; }
          #ecom-invoice { position: absolute; inset: 0 auto auto 0; width: 100%; border: 0 !important; box-shadow: none !important; padding: 0 !important; }
        }
      `}</style>
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between print:hidden">
        <Link href={`/orders/${o.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft className="rtl:rotate-180" />
          {t("back")}
        </Link>
        <Button size="sm" leftIcon={<Printer />} onClick={() => window.print()}>
          {t("print")}
        </Button>
      </div>

      <article id="ecom-invoice" data-theme="light" className="mx-auto w-full max-w-3xl rounded-xl border border-line bg-surface p-8 text-fg shadow-sm sm:p-10">
        <header className="flex flex-col gap-6 border-b border-line pb-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-1">
            <span className="text-xl font-bold">{workspace?.name ?? ""}</span>
            <span className="text-13 text-fg-secondary">{t("subtitle")}</span>
          </div>
          <div className="flex flex-col gap-1 sm:items-end">
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-text">{t("title")}</span>
            <span className="font-mono text-2xl font-bold">#{o.number}</span>
            <span className="text-13 text-fg-secondary">{fmt.dateTime(o.createdAt)}</span>
            <span className="text-13 text-fg-secondary">{ts(o.status)}</span>
          </div>
        </header>

        <section className="grid gap-6 py-6 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <span className="text-11 font-semibold uppercase tracking-wider text-fg-secondary">{t("shipTo")}</span>
            <span className="text-base font-semibold">{o.customer.name}</span>
            <span className="font-mono text-sm">{o.customer.phone}</span>
            <span className="text-sm text-fg">
              {o.customer.address}
              {o.customer.area ? `, ${o.customer.area}` : ""}
              {o.customer.district ? `, ${districtName(o.customer.district, fmt.locale)}` : ""}
            </span>
          </div>
          <div className="flex flex-col gap-1 sm:items-end">
            <span className="text-11 font-semibold uppercase tracking-wider text-fg-secondary">{t("payment")}</span>
            <span className="text-base font-semibold">{t("cod")}</span>
            {o.deliveryZone ? <span className="text-sm text-fg">{o.deliveryZone.name}</span> : null}
          </div>
        </section>

        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-line text-xs text-fg-secondary">
              <th className="py-2 text-start font-semibold">{t("item")}</th>
              <th className="py-2 text-end font-semibold">{t("price")}</th>
              <th className="py-2 text-end font-semibold">{t("qty")}</th>
              <th className="py-2 text-end font-semibold">{t("amount")}</th>
            </tr>
          </thead>
          <tbody>
            {o.items.map((i) => (
              <tr key={i.id} className="border-b border-line-subtle align-top">
                <td className="py-2.5 pe-3">
                  <div className="font-medium">{i.productName}</div>
                  <div className="text-xs text-fg-secondary">
                    {i.variantTitle}
                    {i.sku ? <span className="ms-2 font-mono">{i.sku}</span> : null}
                  </div>
                </td>
                <td className="py-2.5 text-end tabular">{fmt.bdt(i.unitPriceMinor)}</td>
                <td className="py-2.5 text-end tabular">{fmt.number(i.quantity)}</td>
                <td className="py-2.5 text-end font-medium tabular">{fmt.bdt(i.lineTotalMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex justify-end">
          <dl className="flex w-full max-w-xs flex-col gap-1.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-fg-secondary">{t("subtotal")}</dt>
              <dd className="tabular">{fmt.bdt(o.totals.subtotalMinor)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-fg-secondary">{t("delivery")}</dt>
              <dd className="tabular">{fmt.bdt(o.totals.deliveryChargeMinor)}</dd>
            </div>
            {o.totals.discountMinor > 0 ? (
              <div className="flex justify-between">
                <dt className="text-fg-secondary">{t("discount")}</dt>
                <dd className="tabular">− {fmt.bdt(o.totals.discountMinor)}</dd>
              </div>
            ) : null}
            <div className="mt-1 flex justify-between border-t-2 border-fg pt-2 text-base font-bold">
              <dt>{t("collect")}</dt>
              <dd className="tabular">{fmt.bdt(o.totals.totalMinor)}</dd>
            </div>
          </dl>
        </div>

        {o.note ? (
          <section className="mt-6 rounded-lg bg-subtle p-3 text-sm">
            <span className="text-11 font-semibold uppercase tracking-wider text-fg-secondary">{t("note")}</span>
            <p className="mt-1 whitespace-pre-wrap">{o.note}</p>
          </section>
        ) : null}

        <footer className="mt-10 border-t border-line pt-4 text-center text-xs text-fg-tertiary">{t("footer")}</footer>
      </article>
    </div>
  );
}
