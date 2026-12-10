import { Check, Sparkles } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type * as React from "react";
import { ChannelIcon } from "@/components/ui/channel-icon";
import { Logo } from "@/components/shell/logo";
import { LanguageToggle } from "@/components/shell/language-toggle";

/** Split auth layout: form on the left, dark brand panel on the right (desktop). */
export async function AuthShell({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("auth.brand");
  const c = await getTranslations("common");
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <header className="flex items-center justify-between">
          <Link href="/" className="rounded-md focus-visible:shadow-focus focus-visible:outline-none">
            <Logo />
          </Link>
          <LanguageToggle variant="ghost" />
        </header>
        <main id="main" className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[420px] animate-slide-up">{children}</div>
        </main>
        <footer className="flex flex-wrap items-center justify-between gap-3 text-xs text-fg-tertiary">
          <span>{c("footer.rights", { year: new Date().getFullYear() })}</span>
          <nav className="flex gap-4">
            <Link href="/privacy" className="hover:text-fg">
              {c("footer.privacy")}
            </Link>
            <Link href="/terms" className="hover:text-fg">
              {c("footer.terms")}
            </Link>
          </nav>
        </footer>
      </div>

      <aside data-theme="dark" className="relative hidden overflow-hidden bg-sidebar lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-40 -right-32 size-[520px] rounded-full bg-indigo-600/25 blur-3xl" />
          <div className="absolute -bottom-48 -left-24 size-[440px] rounded-full bg-violet-600/15 blur-3xl" />
          <div className="bg-grid absolute inset-0 opacity-[0.35] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
        </div>

        <div className="relative flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white ring-1 ring-white/15">
            <Sparkles className="size-3.5 text-violet-300" />
            {c("app.privateBeta")}
          </span>
        </div>

        <div className="relative flex max-w-lg flex-col gap-8">
          <div className="flex flex-col gap-4">
            <h2 className="text-4xl font-semibold tracking-tight text-white">{t("headline")}</h2>
            <p className="text-base text-slate-300">{t("subhead")}</p>
          </div>
          <ul className="flex flex-col gap-3">
            {(["bangla", "orders", "official"] as const).map((k) => (
              <li key={k} className="flex items-center gap-3 text-slate-200">
                <span className="flex size-6 items-center justify-center rounded-full bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-400/30">
                  <Check className="size-3.5" strokeWidth={3} />
                </span>
                {t(`points.${k}`)}
              </li>
            ))}
          </ul>

          {/* Product preview: a conversation snippet */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 shadow-lg backdrop-blur">
            <div className="mb-4 flex items-center gap-2">
              <ChannelIcon channel="messenger" variant="badge" size={22} />
              <span className="text-sm font-medium text-white">Messenger</span>
              <span className="ms-auto inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 text-[11px] font-medium text-violet-200">
                <Sparkles className="size-3" /> AI
              </span>
            </div>
            <div className="flex flex-col gap-2.5 text-sm">
              <div className="max-w-[80%] self-start rounded-2xl rounded-ss-sm bg-white/10 px-3.5 py-2 text-slate-100">
                আপু, লাল জামদানিটা কি স্টকে আছে? ঢাকার বাইরে ডেলিভারি কত?
              </div>
              <div className="max-w-[85%] self-end rounded-2xl rounded-se-sm bg-violet-600 px-3.5 py-2 text-white">
                জি আপু, স্টকে আছে 😊 ঢাকার বাইরে ডেলিভারি চার্জ ৳১৩০, ২–৩ দিনে পৌঁছে যাবে। অর্ডার কনফার্ম করব?
              </div>
            </div>
          </div>
        </div>

        <dl className="relative grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
          {(["always", "languages", "channels"] as const).map((k) => (
            <div key={k} className="flex flex-col gap-1">
              <dt className="text-xs text-slate-400">{t(`stats.${k}`)}</dt>
              <dd className="text-sm font-semibold text-white">{t(`stats.${k}Value`)}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </div>
  );
}
