import {
  ArrowRight,
  BadgeCheck,
  Bot,
  FlaskConical,
  Hand,
  Languages,
  Lock,
  MessageSquareText,
  Mic,
  PlayCircle,
  Plug,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ProductMock } from "@/components/marketing/product-mock";
import { buttonVariants } from "@/components/ui/button-variants";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { isLocale } from "@/i18n/config";
import { localizeDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing.meta");
  return { title: { absolute: t("title") }, description: t("description") };
}

function SectionHeading({ eyebrow, title, subtitle, center = true }: { eyebrow?: string; title: string; subtitle?: string; center?: boolean }) {
  return (
    <div className={cn("flex max-w-2xl flex-col gap-3", center && "mx-auto items-center text-center")}>
      {eyebrow ? <span className="text-sm font-semibold text-brand-text">{eyebrow}</span> : null}
      <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{title}</h2>
      {subtitle ? <p className="text-base text-fg-secondary text-pretty">{subtitle}</p> : null}
    </div>
  );
}

export default async function LandingPage() {
  const t = await getTranslations("landing");
  const c = await getTranslations("common");
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : "bn";

  const features = [
    { key: "bangla", Icon: Languages, ai: true },
    { key: "orders", Icon: ShoppingBag },
    { key: "inbox", Icon: Users },
    { key: "comments", Icon: MessageSquareText },
    { key: "voice", Icon: Mic, ai: true },
    { key: "handoff", Icon: Hand },
  ] as const;

  const steps = [
    { key: "connect", Icon: Plug },
    { key: "teach", Icon: Bot },
    { key: "test", Icon: FlaskConical },
  ] as const;

  const trust = [
    { key: "verifier", Icon: BadgeCheck },
    { key: "testlab", Icon: FlaskConical },
    { key: "official", Icon: ShieldCheck },
    { key: "data", Icon: Lock },
  ] as const;

  const faqs = ["q1", "q2", "q3", "q4", "q5"] as const;

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 pt-14 pb-20 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:px-8 lg:pt-20 lg:pb-28">
          <div className="flex flex-col items-start gap-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-brand/20 bg-brand-subtle px-3 py-1 text-13 font-medium text-brand-text">
              <span className="relative flex size-2">
                <span className="absolute inset-0 animate-ping rounded-full bg-brand opacity-50" />
                <span className="relative size-2 rounded-full bg-brand" />
              </span>
              {t("hero.badge")}
            </span>
            <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl lg:text-[3.4rem] lg:leading-[1.15]">
              {t.rich("hero.title", {
                accent: (chunks) => <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent dark:from-indigo-400 dark:to-violet-400">{chunks}</span>,
              })}
            </h1>
            <p className="max-w-xl text-lg text-fg-secondary text-pretty">{t("hero.subtitle")}</p>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/signup" className={buttonVariants({ size: "lg" })}>
                {t("hero.primary")}
                <ArrowRight className="rtl:rotate-180" />
              </Link>
              <Link href="/#how" className={buttonVariants({ variant: "secondary", size: "lg" })}>
                <PlayCircle />
                {t("hero.secondary")}
              </Link>
            </div>
            <p className="text-13 text-fg-tertiary">{t("hero.note")}</p>
            <div className="flex flex-col gap-2.5 pt-2">
              <span className="text-xs font-medium text-fg-tertiary">{t("hero.worksWith")}</span>
              <div className="flex flex-wrap items-center gap-2">
                {(["messenger", "facebook", "instagram", "whatsapp"] as const).map((ch) => (
                  <span key={ch} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-13 font-medium shadow-xs">
                    <ChannelIcon channel={ch} size={16} />
                    {c(`channels.${ch}`)}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <ProductMock />
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-20 border-t border-line bg-surface py-20 lg:py-28">
        <div className="mx-auto flex max-w-7xl flex-col gap-14 px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow={t("features.eyebrow")} title={t("features.title")} subtitle={t("features.subtitle")} />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ key, Icon, ...rest }) => {
              const ai = "ai" in rest && rest.ai;
              return (
                <div
                  key={key}
                  className="group relative flex flex-col gap-3 rounded-2xl border border-line bg-canvas p-6 transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-line-hover hover:shadow-md"
                >
                  <span className={cn("flex size-11 items-center justify-center rounded-xl", ai ? "bg-ai-subtle text-ai-text" : "bg-brand-subtle text-brand-text")}>
                    <Icon className="size-5" />
                  </span>
                  <h3 className="text-lg font-semibold">{t(`features.items.${key}.title`)}</h3>
                  <p className="text-sm text-fg-secondary">{t(`features.items.${key}.description`)}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-20 py-20 lg:py-28">
        <div className="mx-auto flex max-w-7xl flex-col gap-14 px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow={t("how.eyebrow")} title={t("how.title")} />
          <ol className="grid gap-6 lg:grid-cols-3">
            {steps.map(({ key, Icon }, i) => (
              <li key={key} className="relative flex flex-col gap-4 rounded-2xl border border-line bg-surface p-7 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="flex size-12 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
                    <Icon className="size-5" />
                  </span>
                  <span className="text-5xl font-bold text-muted select-none" aria-hidden>
                    {localizeDigits(String(i + 1).padStart(2, "0"), locale)}
                  </span>
                </div>
                <h3 className="text-xl font-semibold">{t(`how.steps.${key}.title`)}</h3>
                <p className="text-sm text-fg-secondary">{t(`how.steps.${key}.description`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Trust (dark band) */}
      <section id="trust" data-theme="dark" className="relative scroll-mt-20 overflow-hidden bg-sidebar py-20 text-fg lg:py-28">
        <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 size-[640px] -translate-x-1/2 rounded-full bg-violet-600/15 blur-3xl" />
        <div className="relative mx-auto flex max-w-7xl flex-col gap-14 px-4 sm:px-6 lg:px-8">
          <SectionHeading eyebrow={t("trust.eyebrow")} title={t("trust.title")} subtitle={t("trust.subtitle")} />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {trust.map(({ key, Icon }) => (
              <div key={key} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                <span className="flex size-10 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300">
                  <Icon className="size-5" />
                </span>
                <h3 className="font-semibold text-white">{t(`trust.items.${key}.title`)}</h3>
                <p className="text-sm text-slate-400">{t(`trust.items.${key}.description`)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tutorials teaser */}
      <section className="py-20 lg:py-28">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <SectionHeading center={false} eyebrow={t("tutorials.eyebrow")} title={t("tutorials.title")} subtitle={t("tutorials.subtitle")} />
          <ul className="grid gap-3 sm:grid-cols-2">
            {(["intro", "facebook", "whatsapp", "persona"] as const).map((k, i) => (
              <li key={k} className="group flex items-center gap-3 rounded-xl border border-line bg-surface p-3 shadow-xs">
                <span
                  className={cn(
                    "flex h-14 w-20 shrink-0 items-center justify-center rounded-lg text-white",
                    ["bg-indigo-600", "bg-[#0866ff]", "bg-[#25d366]", "bg-violet-600"][i],
                  )}
                >
                  <PlayCircle className="size-6" />
                </span>
                <span className="text-sm font-medium">{t(`tutorials.items.${k}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 border-t border-line bg-surface py-20 lg:py-28">
        <div className="mx-auto flex max-w-3xl flex-col gap-10 px-4 sm:px-6">
          <SectionHeading title={t("faq.title")} />
          <div className="flex flex-col divide-y divide-line rounded-2xl border border-line bg-canvas">
            {faqs.map((q) => (
              <details key={q} className="group px-6 py-5 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {t(`faq.items.${q}.q`)}
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-line text-fg-tertiary transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm text-fg-secondary">{t(`faq.items.${q}.a`)}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 py-20 sm:px-6 lg:px-8">
        <div className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-[linear-gradient(135deg,#4f46e5,#4338ca_55%,#6d28d9)] px-6 py-14 text-center text-white shadow-lg sm:px-12">
          <div aria-hidden className="bg-grid pointer-events-none absolute inset-0 opacity-10" />
          <div className="relative flex flex-col items-center gap-5">
            <Sparkles className="size-8 text-violet-200" />
            <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{t("cta.title")}</h2>
            <p className="text-indigo-100">{t("cta.subtitle")}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/signup" className={cn(buttonVariants({ size: "lg" }), "bg-white text-indigo-700 hover:bg-indigo-50")}>
                {t("cta.primary")}
                <ArrowRight className="rtl:rotate-180" />
              </Link>
              <Link href="/login" className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "text-white hover:bg-white/10 hover:text-white")}>
                {t("cta.secondary")}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
