import { ArrowRight, FileText, Mail, ShieldCheck, Trash2 } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import type * as React from "react";
import { isLocale } from "@/i18n/config";
import { publicEnv } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Bump when the legal text changes (shown as "Last updated"). */
export const LEGAL_LAST_UPDATED = "2026-12-01";

export type LegalDoc = "privacy" | "terms" | "dataDeletion";

interface LegalSection {
  id: string;
  title: string;
  paragraphs?: string[];
  list?: string[];
  steps?: string[];
  /** Paragraphs rendered after the list/steps. */
  note?: string[];
}

const DOC_HREF: Record<LegalDoc, string> = { privacy: "/privacy", terms: "/terms", dataDeletion: "/data-deletion" };
const DOC_ICON: Record<LegalDoc, React.ReactNode> = {
  privacy: <ShieldCheck className="size-5" />,
  terms: <FileText className="size-5" />,
  dataDeletion: <Trash2 className="size-5" />,
};

/** Renders text with the support email placeholder turned into a mailto link. */
function withEmail(text: string): React.ReactNode {
  const parts = text.split("{email}");
  if (parts.length === 1) return text;
  return parts.flatMap((p, i) =>
    i === 0
      ? [p]
      : [
          <a key={i} href={`mailto:${publicEnv.supportEmail}`} className="font-medium text-fg-link underline-offset-4 hover:underline">
            {publicEnv.supportEmail}
          </a>,
          p,
        ],
  );
}

/**
 * Bilingual legal page (privacy / terms / data deletion). Text lives in messages/{bn,en}/legal.json;
 * the page follows the visitor's UI language (NEXT_LOCALE cookie). `aside` renders above the TOC (e.g. status lookup).
 */
export async function LegalDocument({ doc, aside, children }: { doc: LegalDoc; aside?: React.ReactNode; children?: React.ReactNode }) {
  const t = await getTranslations("legal");
  const raw = await getLocale();
  const locale = isLocale(raw) ? raw : "bn";
  const sections = t.raw(`${doc}.sections`) as LegalSection[];
  const others = (Object.keys(DOC_HREF) as LegalDoc[]).filter((d) => d !== doc);

  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand-subtle/70 to-transparent" />
      <div className="relative mx-auto w-full max-w-6xl px-4 pt-12 pb-20 sm:px-6 lg:px-8 lg:pt-16">
        <header className="flex max-w-3xl flex-col gap-4">
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-brand/15 bg-surface px-3 py-1 text-xs font-medium text-brand-text shadow-xs">
            {DOC_ICON[doc]}
            {t(`${doc}.eyebrow`)}
          </span>
          <h1 className="text-3xl font-semibold tracking-tight text-fg sm:text-4xl">{t(`${doc}.title`)}</h1>
          <p className="text-base leading-relaxed text-fg-secondary">{withEmail(t.raw(`${doc}.intro`) as string)}</p>
          <p className="text-13 text-fg-tertiary">{t("lastUpdated", { date: formatDate(LEGAL_LAST_UPDATED, locale) })}</p>
        </header>

        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <article className="flex min-w-0 flex-col gap-4">
            {children}
            {sections.map((s, idx) => (
              <section key={s.id} id={s.id} className="scroll-mt-24 rounded-2xl border border-line bg-surface p-6 shadow-xs sm:p-7">
                <h2 className="flex items-baseline gap-3 text-lg font-semibold text-fg">
                  <span className="tabular text-sm font-medium text-fg-tertiary">{String(idx + 1).padStart(2, "0")}</span>
                  {s.title}
                </h2>
                <div className="mt-3 flex flex-col gap-3 text-[15px] leading-7 text-fg-secondary">
                  {(s.paragraphs ?? []).map((p, i) => (
                    <p key={`p${i}`}>{withEmail(p)}</p>
                  ))}
                  {s.steps ? (
                    <ol className="flex flex-col gap-2.5">
                      {s.steps.map((step, i) => (
                        <li key={i} className="flex gap-3">
                          <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-xs font-semibold text-brand-text tabular">
                            {i + 1}
                          </span>
                          <span>{withEmail(step)}</span>
                        </li>
                      ))}
                    </ol>
                  ) : null}
                  {s.list ? (
                    <ul className="flex flex-col gap-2">
                      {s.list.map((item, i) => (
                        <li key={i} className="flex gap-3">
                          <span className="mt-[11px] size-1.5 shrink-0 rounded-full bg-brand" />
                          <span>{withEmail(item)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {(s.note ?? []).map((p, i) => (
                    <p key={`n${i}`}>{withEmail(p)}</p>
                  ))}
                </div>
              </section>
            ))}
          </article>

          <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
            {aside}
            <nav aria-label={t("onThisPage")} className="hidden rounded-2xl border border-line bg-surface p-5 shadow-xs lg:block">
              <p className="text-xs font-semibold tracking-wide text-fg-tertiary uppercase">{t("onThisPage")}</p>
              <ol className="mt-3 flex flex-col gap-1">
                {sections.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className="block rounded-md px-2 py-1.5 text-13 text-fg-secondary transition-colors hover:bg-hover hover:text-fg">
                      {s.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-xs">
              <p className="text-sm font-semibold text-fg">{t("questions")}</p>
              <a
                href={`mailto:${publicEnv.supportEmail}`}
                className="mt-2 inline-flex items-center gap-2 text-13 font-medium text-fg-link underline-offset-4 hover:underline"
              >
                <Mail className="size-4" />
                {publicEnv.supportEmail}
              </a>
              <div className="mt-4 border-t border-line pt-4">
                <p className="text-xs font-semibold tracking-wide text-fg-tertiary uppercase">{t("related")}</p>
                <ul className="mt-2 flex flex-col gap-1">
                  {others.map((d) => (
                    <li key={d}>
                      <Link
                        href={DOC_HREF[d]}
                        className={cn("group flex items-center justify-between rounded-md px-2 py-1.5 text-13 text-fg-secondary transition-colors hover:bg-hover hover:text-fg")}
                      >
                        {t(`links.${d}`)}
                        <ArrowRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100 rtl:rotate-180" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
