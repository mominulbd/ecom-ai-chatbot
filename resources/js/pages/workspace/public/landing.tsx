import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    CheckCircle2,
    ChevronDown,
    Info,
    MessageSquare,
    Play,
    Shield,
    ShoppingBag,
    Sparkles,
    Star,
    TrendingUp,
    Truck,
    UsersRound,
} from 'lucide-react';
import type * as React from 'react';
import {
    Avatar,
    Badge,
    Button,
    ChannelBadge,
    ChannelLogo,
} from '@/components/ui';
import {
    PublicShell,
    SectionHeading,
    TUTORIALS_PATH,
} from '@/components/workspace/public/site';
import { useLocale, useT } from '@/i18n';
import { formatBDT, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { dashboard, register } from '@/routes';
import type { SharedProps } from '@/types';

type Plan = {
    key: string;
    name: string;
    price_minor: number;
    ai_replies: number;
    limits: Partial<
        Record<
            'seats' | 'fb_pages' | 'ig_accounts' | 'wa_numbers',
            number | null
        >
    >;
};

type Proof = {
    stats: { value: string; label: string }[];
    quotes: {
        quote: string;
        name: string;
        initials: string;
        business: string;
        badge: string;
    }[];
};

type Props = {
    can_register: boolean;
    support_email: string;
    plans: Plan[];
    trial: { days: number; ai_replies: number };
    faq: { q: string; a: string }[];
    /** Pilot stats + quotes; null until real, consented data replaces the Figma placeholders. */
    proof: Proof | null;
};

const FEATURES = [
    { key: 'bangla', icon: Sparkles, ai: true },
    { key: 'orders', icon: ShoppingBag },
    { key: 'inbox', icon: UsersRound },
    { key: 'comments', icon: MessageSquare },
    { key: 'courier', icon: Truck },
    { key: 'safety', icon: Shield, ai: true },
] as const;

const VIDEOS = [
    { key: 'intro', tag: 'start', length: '2:05' },
    { key: 'whatsapp', tag: 'whatsapp', length: '3:40' },
    { key: 'csv', tag: 'catalog', length: '2:30' },
] as const;

/** Public landing — Figma 00 Public Site · Landing (Light BN 33:8953, Dark 33:20518, EN 33:20785, Mobile 33:30813). */
export default function Landing({
    support_email,
    plans,
    trial,
    faq,
    proof,
}: Props) {
    const t = useT();
    const { auth } = usePage<SharedProps>().props;
    const startHref = auth?.user ? dashboard.url() : register.url();

    return (
        <PublicShell supportEmail={support_email} onLanding>
            <Head title={t('workspace.public.meta.title')}>
                <meta
                    name="description"
                    content={t('workspace.public.meta.description')}
                />
            </Head>

            <Hero startHref={startHref} showProof={proof !== null} />
            <Channels />
            <Features />
            {proof ? <PilotProof proof={proof} /> : null}
            <HowItWorks />
            <Pricing plans={plans} trial={trial} />
            <Tutorials />
            <Faq items={faq} supportEmail={support_email} />
            <CtaBand startHref={startHref} />
        </PublicShell>
    );
}

function Section({
    id,
    tone = 'surface',
    className,
    children,
}: {
    id?: string;
    tone?: 'surface' | 'canvas';
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <section
            id={id}
            className={cn(
                'scroll-mt-[72px]',
                tone === 'surface' ? 'bg-surface' : 'bg-canvas',
            )}
        >
            <div
                className={cn(
                    'mx-auto flex w-full max-w-[1440px] flex-col gap-10 px-4 py-16 sm:px-6 lg:gap-12 lg:px-20 lg:py-[88px]',
                    className,
                )}
            >
                {children}
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- Hero */

function Hero({
    startHref,
    showProof,
}: {
    startHref: string;
    showProof: boolean;
}) {
    const t = useT();

    return (
        <section className="bg-surface">
            <div className="mx-auto grid w-full max-w-[1440px] items-center gap-16 px-4 pt-12 pb-20 sm:px-6 lg:grid-cols-[minmax(0,1fr)_560px] lg:px-20 lg:pt-[72px] lg:pb-32">
                <div className="flex flex-col items-start gap-6">
                    <Badge tone="brand" dot>
                        {t('workspace.public.hero.badge')}
                    </Badge>
                    <h1 className="text-display text-primary">
                        {t('workspace.public.hero.title')}
                    </h1>
                    <p className="max-w-[656px] text-body-lg text-secondary">
                        {t('workspace.public.hero.subtitle')}
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                        <Button asChild size="lg">
                            <Link href={startHref}>
                                {t('workspace.public.hero.primary')}
                                <ArrowRight aria-hidden />
                            </Link>
                        </Button>
                        <Button asChild size="lg" variant="secondary">
                            <a href="#tutorials">
                                <Play aria-hidden />
                                {t('workspace.public.hero.secondary')}
                            </a>
                        </Button>
                    </div>
                    <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
                        {(
                            [
                                'trust_trial',
                                'trust_card',
                                'trust_official',
                            ] as const
                        ).map((k) => (
                            <li
                                key={k}
                                className="flex items-center gap-1.5 text-body-sm text-secondary"
                            >
                                <CheckCircle2
                                    className="size-4 text-success"
                                    aria-hidden
                                />
                                {t(`workspace.public.hero.${k}`)}
                            </li>
                        ))}
                    </ul>
                    {showProof ? (
                        <div className="flex items-center gap-3">
                            <div className="flex -space-x-1.5">
                                {['NJ', 'RH', 'SA', 'TK'].map((n) => (
                                    <Avatar key={n} name={n} size="sm" />
                                ))}
                            </div>
                            <div className="flex flex-col">
                                <span
                                    className="flex gap-0.5 text-warning"
                                    aria-hidden
                                >
                                    {Array.from({ length: 5 }, (_, i) => (
                                        <Star
                                            key={i}
                                            className="size-3.5 fill-current"
                                        />
                                    ))}
                                </span>
                                <span className="text-caption text-secondary">
                                    {t('workspace.public.hero.social_proof')}
                                </span>
                            </div>
                        </div>
                    ) : null}
                </div>
                <HeroPreview />
            </div>
        </section>
    );
}

/** Illustrative product preview (decorative; text is an example conversation). */
function HeroPreview() {
    const t = useT();

    return (
        <figure
            aria-label={t('workspace.public.mock.label')}
            className="relative mx-auto w-full max-w-[560px] lg:mt-6"
        >
            <div className="overflow-hidden rounded-xl border border-subtle bg-surface shadow-lg">
                <div className="flex items-center gap-3 px-4 py-3">
                    <Avatar
                        name={t('workspace.public.mock.customer')}
                        size="md"
                        channel="messenger"
                    />
                    <div className="min-w-0 flex-1">
                        <p className="text-label-lg text-primary">
                            {t('workspace.public.mock.customer')}
                        </p>
                        <p className="truncate text-caption text-secondary">
                            {t('workspace.public.mock.source')}
                        </p>
                    </div>
                    <Badge tone="ai" icon={<Sparkles />}>
                        {t('workspace.public.mock.ai_pill')}
                    </Badge>
                </div>
                <div
                    className="flex flex-col gap-3 border-t border-subtle bg-canvas p-5"
                    aria-hidden
                >
                    <Bubble>{t('workspace.public.mock.q1')}</Bubble>
                    <div className="flex justify-end">
                        <div className="flex max-w-[368px] flex-col gap-1 rounded-lg bg-accent-subtle px-3.5 py-2.5">
                            <span className="flex items-center gap-1 text-label-sm text-accent-text">
                                <Sparkles className="size-3" />
                                {t('workspace.public.mock.ai_label')}
                            </span>
                            <p className="text-body text-primary">
                                {t('workspace.public.mock.a1')}
                            </p>
                        </div>
                    </div>
                    <div className="flex justify-end">
                        <div className="flex w-full max-w-[340px] items-center gap-3 rounded-lg border border-subtle bg-surface p-2.5">
                            <div className="size-12 shrink-0 rounded-md bg-muted" />
                            <div className="flex min-w-0 flex-col">
                                <span className="text-label text-primary">
                                    {t('workspace.public.mock.product')}
                                </span>
                                <span className="text-caption text-secondary">
                                    {t('workspace.public.mock.product_meta')}
                                </span>
                            </div>
                        </div>
                    </div>
                    <Bubble>{t('workspace.public.mock.q2')}</Bubble>
                    <div className="flex justify-center">
                        <span className="flex items-center gap-2 rounded-md bg-success-subtle px-3 py-2 text-label text-success-text">
                            <CheckCircle2 className="size-4" />
                            {t('workspace.public.mock.order')}
                        </span>
                    </div>
                </div>
            </div>
            <div
                aria-hidden
                className="absolute -bottom-14 -left-24 hidden w-[248px] flex-col gap-2 rounded-lg border border-subtle bg-surface p-4 shadow-lg xl:flex"
            >
                <span className="flex items-center gap-1.5 text-label-sm text-secondary">
                    <Sparkles className="size-3.5 text-accent" />
                    {t('workspace.public.mock.night')}
                </span>
                <span className="flex items-end gap-2">
                    <span className="text-h2 text-primary">
                        {t('workspace.public.mock.night_replies')}
                    </span>
                    <span className="text-body-sm text-secondary">
                        {t('workspace.public.mock.replies')}
                    </span>
                    <span className="text-h2 text-primary">
                        {t('workspace.public.mock.night_orders')}
                    </span>
                    <span className="text-body-sm text-secondary">
                        {t('workspace.public.mock.orders')}
                    </span>
                </span>
                <svg
                    viewBox="0 0 216 36"
                    className="h-9 w-full text-accent"
                    fill="none"
                >
                    <polyline
                        points="0,30 24,26 48,28 72,20 96,22 120,14 144,16 168,9 192,11 216,4"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
                <span className="flex items-center gap-1 text-label-sm text-success-text">
                    <TrendingUp className="size-3.5" />
                    {t('workspace.public.mock.night_trend')}
                </span>
            </div>
            <div
                aria-hidden
                className="absolute -top-14 -right-8 hidden items-center gap-2.5 rounded-lg border border-subtle bg-surface p-3 shadow-md xl:flex"
            >
                <Avatar name="FA" size="sm" status="online" />
                <span className="flex flex-col">
                    <span className="text-label text-primary">
                        {t('workspace.public.mock.handoff')}
                    </span>
                    <span className="text-caption text-secondary">
                        {t('workspace.public.mock.handoff_reason')}
                    </span>
                </span>
            </div>
        </figure>
    );
}

function Bubble({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex">
            <p className="max-w-[330px] rounded-lg border border-subtle bg-surface px-3.5 py-2.5 text-body text-primary">
                {children}
            </p>
        </div>
    );
}

/* ---------------------------------------------------------------- Channels strip */

function Channels() {
    const t = useT();
    const items = [
        ['messenger', 'messenger'],
        ['facebook', 'facebook'],
        ['instagram', 'instagram'],
        ['whatsapp', 'whatsapp'],
        ['tiktok', 'tiktok'],
    ] as const;

    return (
        <section className="border-y border-subtle bg-canvas">
            <div className="mx-auto flex w-full max-w-[1440px] flex-col items-center gap-5 px-4 py-10 sm:px-6 lg:px-20">
                <p className="text-center text-label-lg text-secondary">
                    {t('workspace.public.channels.title')}
                </p>
                <ul className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
                    {items.map(([key, channel]) => (
                        <li
                            key={key}
                            className="flex items-center gap-2 text-label-lg text-primary"
                        >
                            <ChannelLogo channel={channel} size={24} />
                            {t(`workspace.public.channels.${key}`)}
                            {key === 'tiktok' ? (
                                <Badge tone="neutral" size="sm">
                                    {t('workspace.public.channels.soon')}
                                </Badge>
                            ) : null}
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- Features */

function Features() {
    const t = useT();

    return (
        <Section id="features">
            <SectionHeading
                eyebrow={t('workspace.public.features.eyebrow')}
                title={t('workspace.public.features.title')}
                subtitle={t('workspace.public.features.subtitle')}
                className="max-w-[720px]"
            />
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {FEATURES.map(({ key, icon: Icon, ...f }) => (
                    <li
                        key={key}
                        className="flex flex-col gap-3 rounded-lg border border-subtle bg-surface p-6"
                    >
                        <span
                            className={cn(
                                'flex size-10 items-center justify-center rounded-md',
                                'ai' in f
                                    ? 'bg-accent-subtle text-accent-text'
                                    : 'bg-brand-subtle text-brand-text',
                            )}
                        >
                            <Icon className="size-5" aria-hidden />
                        </span>
                        <h3 className="text-h4 text-primary">
                            {t(`workspace.public.features.items.${key}.title`)}
                        </h3>
                        <p className="text-body text-secondary">
                            {t(
                                `workspace.public.features.items.${key}.description`,
                            )}
                        </p>
                    </li>
                ))}
            </ul>
        </Section>
    );
}

/* ---------------------------------------------------------------- Pilot proof (hidden until approved) */

function PilotProof({ proof }: { proof: Proof }) {
    const t = useT();

    return (
        <Section tone="canvas" className="gap-10">
            <SectionHeading
                eyebrow={t('workspace.public.proof.eyebrow')}
                title={t('workspace.public.proof.title')}
            />
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {proof.stats.map((s) => (
                    <li
                        key={s.label}
                        className="flex flex-col gap-1 rounded-lg border border-subtle bg-surface p-6"
                    >
                        <span className="text-h1 text-brand-text">
                            {s.value}
                        </span>
                        <span className="text-body-sm text-secondary">
                            {s.label}
                        </span>
                    </li>
                ))}
            </ul>
            <ul className="grid gap-6 lg:grid-cols-3">
                {proof.quotes.map((q) => (
                    <li
                        key={q.name}
                        className="flex flex-col gap-4 rounded-lg border border-subtle bg-surface p-6 shadow-xs"
                    >
                        <blockquote className="text-body-lg text-primary">
                            {q.quote}
                        </blockquote>
                        <div className="flex items-center gap-3">
                            <Avatar name={q.initials} size="md" />
                            <div className="min-w-0 flex-1">
                                <p className="text-label-lg text-primary">
                                    {q.name}
                                </p>
                                <p className="truncate text-caption text-secondary">
                                    {q.business}
                                </p>
                            </div>
                            <Badge tone="success" size="sm">
                                {q.badge}
                            </Badge>
                        </div>
                    </li>
                ))}
            </ul>
        </Section>
    );
}

/* ---------------------------------------------------------------- How it works */

function HowItWorks() {
    const t = useT();
    const locale = useLocale();

    return (
        <Section id="how" tone="canvas">
            <SectionHeading
                eyebrow={t('workspace.public.how.eyebrow')}
                title={t('workspace.public.how.title')}
                subtitle={t('workspace.public.how.subtitle')}
            />
            <ol className="grid gap-6 lg:grid-cols-3">
                {(['connect', 'teach', 'test'] as const).map((key, i) => (
                    <li
                        key={key}
                        className="flex flex-col gap-4 rounded-xl border border-subtle bg-surface p-7"
                    >
                        <span className="flex size-9 items-center justify-center rounded-full bg-brand text-title text-on-brand">
                            {formatNumber(i + 1, locale)}
                        </span>
                        <h3 className="text-h3 text-primary">
                            {t(`workspace.public.how.steps.${key}.title`)}
                        </h3>
                        <p className="text-body text-secondary">
                            {t(`workspace.public.how.steps.${key}.description`)}
                        </p>
                        {key === 'connect' ? (
                            <div className="flex flex-wrap gap-2">
                                <ChannelBadge channel="messenger" />
                                <ChannelBadge channel="instagram" />
                                <ChannelBadge channel="whatsapp" />
                            </div>
                        ) : (
                            <Link
                                href={TUTORIALS_PATH}
                                className="flex items-center gap-1.5 text-label text-link hover:underline"
                            >
                                <Play className="size-3.5" aria-hidden />
                                {t('workspace.public.how.watch')}
                            </Link>
                        )}
                    </li>
                ))}
            </ol>
        </Section>
    );
}

/* ---------------------------------------------------------------- Pricing teaser */

function Pricing({ plans, trial }: { plans: Plan[]; trial: Props['trial'] }) {
    const t = useT();
    const locale = useLocale();
    const n = (v: number) => formatNumber(v, locale);
    const limit = (v: number | null | undefined, key: string) =>
        v === null
            ? `${t('workspace.public.pricing.unlimited')}`
            : v
              ? t(`workspace.public.pricing.${key}`, { count: v })
              : null;

    return (
        <Section id="pricing" className="gap-10">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <SectionHeading
                    eyebrow={t('workspace.public.pricing.eyebrow')}
                    title={t('workspace.public.pricing.title')}
                    subtitle={t('workspace.public.pricing.subtitle')}
                />
                <Button
                    asChild
                    variant="secondary"
                    className="self-start lg:self-auto"
                >
                    <Link href={register.url()}>
                        {t('workspace.public.pricing.all_plans')}
                        <ArrowRight aria-hidden />
                    </Link>
                </Button>
            </div>
            {plans.length > 0 ? (
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {plans.map((p) => {
                        const popular = p.key === 'growth';

                        return (
                            <li
                                key={p.key}
                                className={cn(
                                    'flex flex-col gap-2 rounded-lg p-6',
                                    popular
                                        ? 'border-2 border-brand bg-brand-subtle'
                                        : 'border border-default bg-surface',
                                )}
                            >
                                <div className="flex items-center gap-2">
                                    <span
                                        className="text-title text-primary"
                                        lang="en"
                                    >
                                        {p.name}
                                    </span>
                                    {popular ? (
                                        <Badge tone="brand" size="sm">
                                            {t(
                                                'workspace.public.pricing.popular',
                                            )}
                                        </Badge>
                                    ) : null}
                                </div>
                                <p className="flex items-end gap-1">
                                    <span className="text-h2 text-primary">
                                        {formatBDT(p.price_minor, locale)}
                                    </span>
                                    <span className="text-body-sm text-secondary">
                                        {t('workspace.public.pricing.per')}
                                    </span>
                                </p>
                                <p className="text-label-lg text-primary">
                                    {t('workspace.public.pricing.replies', {
                                        count: n(p.ai_replies),
                                    })}
                                </p>
                                <p className="text-body-sm text-secondary">
                                    {[
                                        limit(p.limits.fb_pages, 'pages'),
                                        p.limits.wa_numbers
                                            ? limit(p.limits.wa_numbers, 'wa')
                                            : limit(p.limits.ig_accounts, 'ig'),
                                        limit(p.limits.seats, 'seats'),
                                    ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </p>
                            </li>
                        );
                    })}
                </ul>
            ) : null}
            <p className="flex items-start gap-2 text-body-sm text-secondary">
                <Info className="mt-[3px] size-4 shrink-0" aria-hidden />
                {t('workspace.public.pricing.note', {
                    days: n(trial.days),
                    replies: n(trial.ai_replies),
                })}
            </p>
        </Section>
    );
}

/* ---------------------------------------------------------------- Tutorials teaser */

function Tutorials() {
    const t = useT();

    return (
        <Section id="tutorials" tone="canvas" className="gap-10">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <SectionHeading
                    eyebrow={t('workspace.public.tutorials.eyebrow')}
                    title={t('workspace.public.tutorials.title')}
                    subtitle={t('workspace.public.tutorials.subtitle')}
                />
                <Button
                    asChild
                    variant="secondary"
                    className="self-start lg:self-auto"
                >
                    <Link href={TUTORIALS_PATH}>
                        {t('workspace.public.tutorials.all')}
                        <ArrowRight aria-hidden />
                    </Link>
                </Button>
            </div>
            <ul className="grid gap-6 md:grid-cols-3">
                {VIDEOS.map((v) => (
                    <li key={v.key}>
                        <Link
                            href={TUTORIALS_PATH}
                            className="group flex flex-col gap-3"
                        >
                            <span className="relative flex aspect-[410/228] items-center justify-center overflow-hidden rounded-lg bg-muted">
                                <span className="flex size-14 items-center justify-center rounded-full bg-surface text-brand shadow-md transition-transform group-hover:scale-105">
                                    <Play
                                        className="size-6 fill-current"
                                        aria-hidden
                                    />
                                </span>
                                <span
                                    className="absolute bottom-4 left-3 rounded-sm bg-black/70 px-2 py-0.5 text-label-sm text-white tabular-nums"
                                    lang="en"
                                >
                                    {v.length}
                                </span>
                            </span>
                            <span className="text-title text-primary group-hover:text-brand-text">
                                {t(`workspace.public.tutorials.items.${v.key}`)}
                            </span>
                            <span className="flex items-center gap-2">
                                <Badge tone="brand" size="sm">
                                    {t(
                                        `workspace.public.tutorials.tags.${v.tag}`,
                                    )}
                                </Badge>
                                <span className="text-caption text-secondary">
                                    {t('workspace.public.tutorials.voice')}
                                </span>
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </Section>
    );
}

/* ---------------------------------------------------------------- FAQ */

function Faq({
    items,
    supportEmail,
}: {
    items: Props['faq'];
    supportEmail: string;
}) {
    const t = useT();

    return (
        <Section id="faq" className="lg:flex-row lg:gap-16">
            <div className="flex flex-col gap-4 lg:w-[400px] lg:shrink-0">
                <p className="text-overline text-brand-text">
                    {t('workspace.public.faq.eyebrow')}
                </p>
                <h2 className="text-h1 text-primary">
                    {t('workspace.public.faq.title')}
                </h2>
                <p className="text-body text-secondary">
                    {t('workspace.public.faq.subtitle', { email: '' })}
                    <a
                        href={`mailto:${supportEmail}`}
                        className="text-link hover:underline"
                    >
                        {supportEmail}
                    </a>
                </p>
            </div>
            <div className="flex min-w-0 flex-1 flex-col divide-y divide-subtle border-b border-subtle">
                {items.map((item, i) => (
                    <details key={item.q} className="group py-5" open={i === 0}>
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-title text-primary [&::-webkit-details-marker]:hidden">
                            {item.q}
                            <ChevronDown
                                className="size-5 shrink-0 text-secondary transition-transform group-open:rotate-180"
                                aria-hidden
                            />
                        </summary>
                        <p className="mt-2 text-body text-secondary">
                            {item.a}
                        </p>
                    </details>
                ))}
            </div>
        </Section>
    );
}

/* ---------------------------------------------------------------- CTA band */

function CtaBand({ startHref }: { startHref: string }) {
    const t = useT();

    return (
        <section className="bg-canvas">
            <div className="mx-auto w-full max-w-[1440px] px-4 py-16 sm:px-6 lg:px-20">
                <div className="flex flex-col gap-8 rounded-xl bg-brand px-6 py-10 text-on-brand sm:px-14 sm:py-12 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-col gap-2">
                        <h2 className="text-h2">
                            {t('workspace.public.cta.title')}
                        </h2>
                        <p className="text-body-lg">
                            {t('workspace.public.cta.subtitle')}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <Button
                            asChild
                            size="lg"
                            className="bg-transparent text-on-brand hover:bg-brand-hover"
                        >
                            <Link href={register.url()}>
                                {t('workspace.public.cta.waitlist')}
                            </Link>
                        </Button>
                        <Button asChild size="lg" variant="secondary">
                            <Link href={startHref}>
                                {t('workspace.public.cta.primary')}
                                <ArrowRight aria-hidden />
                            </Link>
                        </Button>
                    </div>
                </div>
            </div>
        </section>
    );
}
