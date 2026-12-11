import { Head, Link } from '@inertiajs/react';
import { Check, FileText, Mail, Printer, ShieldCheck } from 'lucide-react';
import { LocaleSwitcher } from '@/components/shell';
import { Badge, Button } from '@/components/ui';
import { LegalSectionBlock } from '@/components/workspace/public/legal';
import {
    LegalBreadcrumb,
    PublicShell,
    withEmail,
} from '@/components/workspace/public/site';
import type { LegalSection } from '@/components/workspace/public/legal';
import { useLocale, useT } from '@/i18n';
import { formatDate, formatNumber } from '@/lib/format';
import { dataDeletion, privacy, terms } from '@/routes/public';

type Props = {
    doc: 'privacy' | 'terms';
    intro: string;
    sections: LegalSection[];
    summary: string[];
    support_email: string;
    last_updated: string;
    version: string;
    reading_minutes: number;
};

/** Privacy policy / Terms of service — Figma 00 Public Site · Legal (Light BN 33:84533, EN 33:84750). */
export default function Legal({
    doc,
    intro,
    sections,
    summary,
    support_email,
    last_updated,
    version,
    reading_minutes,
}: Props) {
    const t = useT();
    const locale = useLocale();
    const title = t(`workspace.public.${doc}.title`);
    const Icon = doc === 'privacy' ? ShieldCheck : FileText;
    const related = [
        { key: 'privacy', href: privacy.url() },
        { key: 'terms', href: terms.url() },
        { key: 'data_deletion', href: dataDeletion.url() },
    ].filter((r) => r.key !== doc);

    return (
        <PublicShell supportEmail={support_email}>
            <Head title={title} />

            <header className="bg-surface">
                <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-4 pt-14 pb-10 sm:px-6 lg:px-20">
                    <LegalBreadcrumb current={title} />
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <div className="flex flex-col gap-3">
                            <h1 className="flex items-center gap-3 text-h1 text-primary">
                                <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-text">
                                    <Icon className="size-[22px]" aria-hidden />
                                </span>
                                {title}
                            </h1>
                            <p className="text-body-sm text-secondary">
                                {t('workspace.public.legal.last_updated', {
                                    date: formatDate(last_updated, locale),
                                })}
                                {' · '}
                                {t('workspace.public.legal.reading_time', {
                                    count: reading_minutes,
                                })}
                            </p>
                        </div>
                        <div className="flex items-center gap-3 print:hidden">
                            <LocaleSwitcher />
                            <Button
                                variant="secondary"
                                leadingIcon={<Printer />}
                                onClick={() => window.print()}
                            >
                                {t('workspace.public.legal.print')}
                            </Button>
                        </div>
                    </div>
                </div>
            </header>

            <div className="mx-auto grid w-full max-w-[1440px] gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)_240px] lg:gap-12 lg:px-20">
                <aside className="order-2 flex flex-col gap-4 lg:sticky lg:top-24 lg:order-1 lg:self-start print:hidden">
                    <nav
                        aria-label={t('workspace.public.legal.on_this_page')}
                        className="hidden rounded-lg border border-subtle bg-surface p-3 lg:block"
                    >
                        <p className="px-2 pb-2 text-caption text-secondary">
                            {t('workspace.public.legal.on_this_page')}
                        </p>
                        <ol className="flex flex-col gap-0.5">
                            {sections.map((s, i) => (
                                <li key={s.id}>
                                    <a
                                        href={`#${s.id}`}
                                        className="flex gap-2 rounded-md px-2 py-1.5 text-body-sm text-secondary transition-colors hover:bg-hover hover:text-primary"
                                    >
                                        <span className="text-tertiary tabular-nums">
                                            {formatNumber(
                                                i + 1,
                                                locale,
                                            ).padStart(
                                                2,
                                                formatNumber(0, locale),
                                            )}
                                        </span>
                                        {s.title}
                                    </a>
                                </li>
                            ))}
                        </ol>
                    </nav>
                    <div className="rounded-lg border border-subtle bg-surface p-4">
                        <p className="text-label-lg text-primary">
                            {t('workspace.public.legal.questions')}
                        </p>
                        <a
                            href={`mailto:${support_email}`}
                            className="mt-1 inline-flex items-center gap-1.5 text-body-sm text-link hover:underline"
                        >
                            <Mail className="size-4" aria-hidden />
                            {support_email}
                        </a>
                        <p className="mt-4 border-t border-subtle pt-3 text-caption text-secondary">
                            {t('workspace.public.legal.related')}
                        </p>
                        <ul className="mt-1 flex flex-col">
                            {related.map((r) => (
                                <li key={r.key}>
                                    <Link
                                        href={r.href}
                                        className="block rounded-md py-1 text-body-sm text-secondary hover:text-primary"
                                    >
                                        {t(
                                            `workspace.public.legal.links.${r.key}`,
                                        )}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                </aside>

                <article className="order-1 flex min-w-0 flex-col gap-8 lg:order-2">
                    {summary.length > 0 ? (
                        <section className="rounded-lg bg-brand-subtle p-5">
                            <h2 className="text-label-lg text-brand-text">
                                {t('workspace.public.legal.summary_title')}
                            </h2>
                            <ul className="mt-3 flex flex-col gap-2">
                                {summary.map((s) => (
                                    <li
                                        key={s}
                                        className="flex gap-2 text-body text-primary"
                                    >
                                        <Check
                                            className="mt-1 size-4 shrink-0 text-brand-text"
                                            aria-hidden
                                        />
                                        {s}
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ) : null}
                    <p className="text-body-lg text-secondary">
                        {withEmail(intro, support_email)}
                    </p>
                    {sections.map((s, i) => (
                        <LegalSectionBlock
                            key={s.id}
                            section={s}
                            index={i}
                            email={support_email}
                        />
                    ))}
                </article>

                <aside className="order-3 lg:sticky lg:top-24 lg:self-start print:hidden">
                    <div className="rounded-lg border border-subtle bg-surface p-4">
                        <p className="text-label-lg text-primary">
                            {t('workspace.public.legal.versions')}
                        </p>
                        <div className="mt-3 flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2">
                                <span className="font-mono text-body-sm text-primary">
                                    {version}
                                </span>
                                <Badge tone="success" size="sm">
                                    {t('workspace.public.legal.current')}
                                </Badge>
                            </span>
                            <span className="text-caption text-secondary">
                                {formatDate(last_updated, locale)}
                            </span>
                        </div>
                    </div>
                </aside>
            </div>
        </PublicShell>
    );
}
