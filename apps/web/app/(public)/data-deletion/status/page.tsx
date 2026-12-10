import type { DataDeletionStatusResponse } from "@ecom/contracts";
import { AlertTriangle, ArrowLeft, CheckCircle2, CircleDashed, Clock, Loader2, SearchX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import type * as React from "react";
import { isLocale } from "@/i18n/config";
import { ApiError } from "@/lib/api-error";
import { serverApi } from "@/lib/api-server";
import { publicEnv } from "@/lib/env";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { StatusLookupForm } from "../_components/status-lookup-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal.deletionStatus");
  return { title: t("title"), robots: { index: false, follow: false } };
}

type Lookup =
  | { kind: "empty" }
  | { kind: "invalid" }
  | { kind: "notFound" }
  | { kind: "error" }
  | { kind: "ok"; data: DataDeletionStatusResponse };

async function lookup(code: string | undefined): Promise<Lookup> {
  const trimmed = code?.trim();
  if (!trimmed) return { kind: "empty" };
  if (trimmed.length < 4 || trimmed.length > 64) return { kind: "invalid" };
  try {
    const data = await serverApi.call("metaDataDeletionStatus", { query: { code: trimmed } });
    return { kind: "ok", data };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.kind === "notFound" || error.status === 404) return { kind: "notFound" };
      if (error.kind === "validation") return { kind: "invalid" };
    }
    return { kind: "error" };
  }
}

const STEPS = ["received", "processing", "completed"] as const;

/** Public status page for a data deletion request: /data-deletion/status?code=<confirmation code>. */
export default async function DeletionStatusPage({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const sp = await searchParams;
  const code = Array.isArray(sp.code) ? sp.code[0] : sp.code;
  const [t, raw, result] = await Promise.all([getTranslations("legal.deletionStatus"), getLocale(), lookup(code)]);
  const locale = isLocale(raw) ? raw : "bn";

  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-brand-subtle/70 to-transparent" />
      <div className="relative mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-12 pb-20 sm:px-6 lg:pt-16">
        <Link href="/data-deletion" className="inline-flex w-fit items-center gap-1.5 text-13 font-medium text-fg-secondary hover:text-fg">
          <ArrowLeft className="size-4 rtl:rotate-180" />
          {t("back")}
        </Link>
        <header className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight text-fg">{t("title")}</h1>
          <p className="text-base text-fg-secondary">{t("description")}</p>
        </header>

        <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-7">
          {result.kind === "ok" ? (
            <StatusResult data={result.data} locale={locale} t={t} />
          ) : (
            <div className="flex flex-col gap-5">
              {result.kind === "notFound" ? (
                <Notice tone="warning" icon={<SearchX />} title={t("notFound.title")} body={t("notFound.description")} />
              ) : result.kind === "invalid" ? (
                <Notice tone="warning" icon={<AlertTriangle />} title={t("invalid")} />
              ) : result.kind === "error" ? (
                <Notice tone="danger" icon={<AlertTriangle />} title={t("error")} />
              ) : (
                <p className="text-sm text-fg-secondary">{t("empty")}</p>
              )}
              <StatusLookupForm defaultCode={code} compact />
            </div>
          )}
        </div>

        {result.kind === "ok" ? (
          <div className="rounded-2xl border border-line bg-surface p-5 shadow-xs">
            <p className="mb-3 text-sm font-semibold">{t("lookupAnother")}</p>
            <StatusLookupForm compact />
          </div>
        ) : null}

        <p className="text-13 text-fg-tertiary">
          <a href={`mailto:${publicEnv.supportEmail}`} className="font-medium text-fg-link underline-offset-4 hover:underline">
            {publicEnv.supportEmail}
          </a>
        </p>
      </div>
    </div>
  );
}

function Notice({ tone, icon, title, body }: { tone: "warning" | "danger"; icon: React.ReactNode; title: string; body?: string }) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-xl border px-4 py-3",
        tone === "danger" ? "border-danger/30 bg-danger-subtle text-danger-text" : "border-warning/30 bg-warning-subtle text-warning-text",
      )}
    >
      <span className="mt-0.5 [&_svg]:size-[18px]">{icon}</span>
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-semibold">{title}</p>
        {body ? <p className="text-13 opacity-90">{body}</p> : null}
      </div>
    </div>
  );
}

function StatusResult({
  data,
  locale,
  t,
}: {
  data: DataDeletionStatusResponse;
  locale: "bn" | "en";
  t: Awaited<ReturnType<typeof getTranslations<"legal.deletionStatus">>>;
}) {
  const failed = data.status === "failed";
  const current = failed ? 1 : STEPS.indexOf(data.status as (typeof STEPS)[number]);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium tracking-wide text-fg-tertiary uppercase">{t("codeLabel")}</span>
          <span className="font-mono text-lg font-semibold tracking-wider text-fg">{data.confirmationCode}</span>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-13 font-semibold",
            data.status === "completed" && "bg-success-subtle text-success-text",
            data.status === "failed" && "bg-danger-subtle text-danger-text",
            (data.status === "received" || data.status === "processing") && "bg-brand-subtle text-brand-text",
          )}
        >
          {data.status === "completed" ? (
            <CheckCircle2 className="size-4" />
          ) : data.status === "failed" ? (
            <AlertTriangle className="size-4" />
          ) : data.status === "processing" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Clock className="size-4" />
          )}
          {t(`statuses.${data.status}`)}
        </span>
      </div>

      <ol className="grid grid-cols-3 gap-2" aria-label={t("title")}>
        {STEPS.map((s, i) => {
          const done = !failed && i <= current;
          const active = !failed && i === current;
          return (
            <li key={s} className="flex flex-col gap-2">
              <span
                className={cn(
                  "h-1.5 rounded-full",
                  done ? (data.status === "completed" ? "bg-success" : "bg-brand") : failed && i === 1 ? "bg-danger" : "bg-muted",
                )}
              />
              <span className={cn("flex items-center gap-1.5 text-xs", active || done ? "font-medium text-fg" : "text-fg-tertiary")}>
                {done ? <CheckCircle2 className="size-3.5" /> : <CircleDashed className="size-3.5" />}
                {t(`statuses.${s}`)}
              </span>
            </li>
          );
        })}
      </ol>

      <p className="text-sm text-fg-secondary">{t(`statusHelp.${data.status}`)}</p>

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-line pt-4 text-13">
        <dt className="text-fg-tertiary">{t("requestedAt")}</dt>
        <dd className="text-fg">{formatDateTime(data.requestedAt, locale)}</dd>
        {data.completedAt ? (
          <>
            <dt className="text-fg-tertiary">{t("completedAt")}</dt>
            <dd className="text-fg">{formatDateTime(data.completedAt, locale)}</dd>
          </>
        ) : null}
      </dl>
    </div>
  );
}
