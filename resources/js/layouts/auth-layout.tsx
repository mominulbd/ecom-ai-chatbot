import { Link } from '@inertiajs/react';
import { CheckCircle2, Clock, ShieldCheck, Sparkles } from 'lucide-react';
import type * as React from 'react';
import { ChannelLogo } from '@/components/ui/channel-icon';
import { LocaleSwitcher } from '@/components/shell/locale-switcher';
import { Logo } from '@/components/shell/logo';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';

export type AuthLayoutProps = {
    children: React.ReactNode;
    /** Top-right prompt, e.g. "নতুন? ফ্রি অ্যাকাউন্ট খুলুন". */
    aside?: {
        text: React.ReactNode;
        linkLabel: React.ReactNode;
        href: string;
        method?: 'get' | 'post';
    } | null;
    /** Hide the indigo brand panel (narrow flows such as confirm password). */
    hideBrand?: boolean;
};

/**
 * Auth layout — Figma 01 Auth (Sign in 33:46859): 600px brand panel (brand/primary, padding 56/48) +
 * form column on bg/canvas (top row px40 py24 with prompt + language switch, centred card 480 = 40 + 400 + 40,
 * footer px40 py24). Below lg the brand panel is hidden and the card fills the width (Mobile 33:47313).
 */
export default function AuthLayout({
    children,
    aside,
    hideBrand,
}: AuthLayoutProps) {
    const t = useT();

    return (
        <div className="flex min-h-dvh bg-canvas lg:h-dvh lg:overflow-hidden">
            {hideBrand ? null : <BrandPanel />}
            <div className="flex min-w-0 flex-1 flex-col lg:overflow-y-auto">
                <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-10 sm:py-6">
                    <span className={cn(!hideBrand && 'lg:hidden')}>
                        <Logo />
                    </span>
                    {aside ? (
                        <p
                            className={cn(
                                'hidden text-body text-secondary',
                                hideBrand ? 'sm:block' : 'lg:block',
                            )}
                        >
                            {aside.text}{' '}
                            <Link
                                href={aside.href}
                                method={aside.method}
                                as={aside.method === 'post' ? 'button' : 'a'}
                                className="rounded-xs text-label-lg text-link outline-none hover:underline focus-visible:shadow-focus"
                            >
                                {aside.linkLabel}
                            </Link>
                        </p>
                    ) : (
                        <span className="hidden lg:block" />
                    )}
                    <LocaleSwitcher />
                </div>
                <main className="flex flex-1 items-start justify-center px-4 py-4 sm:items-center sm:px-10 sm:py-6">
                    <div className="w-full max-w-[480px] rounded-xl border-subtle bg-surface px-5 py-6 sm:border sm:px-10 sm:py-8 sm:shadow-md">
                        <div className="flex flex-col gap-4">{children}</div>
                    </div>
                </main>
                <footer className="flex flex-col items-center justify-between gap-3 px-4 py-6 text-caption text-tertiary sm:flex-row sm:px-10">
                    <span className="flex items-center gap-1.5 text-center">
                        <ShieldCheck
                            className="size-3.5 shrink-0 text-success"
                            aria-hidden
                        />
                        {t('core.auth.footer_secure')}
                    </span>
                    <nav className="flex items-center gap-4">
                        <a href="/privacy" className="hover:text-primary">
                            {t('core.auth.privacy')}
                        </a>
                        <a href="/terms" className="hover:text-primary">
                            {t('core.auth.terms')}
                        </a>
                        <a href="/help" className="hover:text-primary">
                            {t('core.auth.help')}
                        </a>
                    </nav>
                </footer>
            </div>
        </div>
    );
}

/** Auth Brand Panel — Figma local component 33:13188. Colours are on-brand whites over brand/primary. */
function BrandPanel() {
    const t = useT();

    return (
        <aside className="light relative scrollbar-none hidden w-[600px] shrink-0 flex-col gap-6 overflow-y-auto bg-brand px-14 py-12 text-white lg:flex">
            <Logo tone="onBrand" />
            <div className="mt-4 flex flex-col gap-3">
                <h2 className="text-h2 text-white">
                    {t('core.auth.brand.headline')}
                </h2>
                <p className="text-body-lg text-white/85">
                    {t('core.auth.brand.subhead')}
                </p>
            </div>

            {/* Preview card — always light, it depicts the product. */}
            <div
                className="flex w-[440px] max-w-full shrink-0 flex-col gap-3 rounded-xl bg-white p-4 text-[var(--color-slate-900)] shadow-lg"
                aria-hidden
            >
                <div className="flex items-center gap-2">
                    <ChannelLogo channel="messenger" size={24} plate={false} />
                    <div className="flex flex-col">
                        <span
                            lang="bn"
                            className="font-bengali text-label text-[var(--color-slate-900)]"
                        >
                            {t('core.auth.brand.preview_customer')}
                        </span>
                        <span className="text-caption text-[var(--color-slate-550)]">
                            {t('core.auth.brand.preview_meta')}
                        </span>
                    </div>
                </div>
                <div
                    lang="bn"
                    className="w-[300px] max-w-full self-start rounded-lg bg-[var(--color-slate-200)] px-3.5 py-2.5 font-bengali text-body text-[var(--color-slate-900)]"
                >
                    {t('core.auth.brand.preview_question')}
                </div>
                <div className="flex w-[330px] max-w-full flex-col gap-1 self-end rounded-lg bg-[var(--color-violet-50)] px-3.5 py-2.5">
                    <span className="flex items-center gap-1 text-label-sm text-[var(--color-violet-700)]">
                        <Sparkles className="size-3" />
                        {t('core.auth.brand.preview_ai_label')}
                    </span>
                    <span
                        lang="bn"
                        className="font-bengali text-body text-[var(--color-slate-900)]"
                    >
                        {t('core.auth.brand.preview_answer')}
                    </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                    <span
                        lang="bn"
                        className="inline-flex h-6 items-center gap-1 rounded-full bg-[var(--color-emerald-50)] px-2 font-bengali text-label text-[var(--color-emerald-700)]"
                    >
                        <span className="size-1.5 rounded-full bg-[var(--color-emerald-600)]" />
                        {t('core.auth.brand.preview_order')}
                    </span>
                    <span className="flex items-center gap-1 text-caption text-[var(--color-slate-550)]">
                        <Clock className="size-3.5" />
                        {t('core.auth.brand.preview_time')}
                    </span>
                </div>
            </div>

            <ul className="flex flex-col gap-3">
                {(['point_1', 'point_2', 'point_3'] as const).map((k) => (
                    <li
                        key={k}
                        className="flex items-center gap-2.5 text-body text-white"
                    >
                        <CheckCircle2
                            className="size-[18px] shrink-0"
                            aria-hidden
                        />
                        {t(`core.auth.brand.${k}`)}
                    </li>
                ))}
            </ul>

            <figure className="flex flex-col gap-4 rounded-lg border border-white p-4">
                <blockquote className="text-body-lg text-white">
                    {t('core.auth.brand.testimonial')}
                </blockquote>
                <figcaption className="flex items-center gap-2">
                    <span
                        className="flex size-6 items-center justify-center rounded-full bg-white/20 text-label-sm text-white ring-1 ring-white"
                        aria-hidden
                    >
                        NJ
                    </span>
                    <span className="flex flex-col">
                        <span className="text-label text-white">
                            {t('core.auth.brand.testimonial_name')}
                        </span>
                        <span className="text-caption text-white/75">
                            {t('core.auth.brand.testimonial_role')}
                        </span>
                    </span>
                </figcaption>
            </figure>

            <div className="flex items-center gap-3">
                <span
                    className="flex items-center gap-2 rounded-full bg-white px-2.5 py-1.5"
                    aria-hidden
                >
                    {(
                        [
                            'messenger',
                            'instagram',
                            'whatsapp',
                            'tiktok',
                        ] as const
                    ).map((c) => (
                        <ChannelLogo
                            key={c}
                            channel={c}
                            size={18}
                            plate={false}
                        />
                    ))}
                </span>
                <span className="flex items-center gap-1.5 text-caption text-white/90">
                    <ShieldCheck className="size-4" aria-hidden />
                    {t('core.auth.brand.trust')}
                </span>
            </div>
        </aside>
    );
}
