import { Link, usePage } from '@inertiajs/react';
import { ArrowRight, ChevronRight, Menu } from 'lucide-react';
import * as React from 'react';
import { LocaleSwitcher, Logo } from '@/components/shell';
import {
    Button,
    ChannelLogo,
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui';
import { useLocale, useT } from '@/i18n';
import { localizeDigits } from '@/lib/format';
import { cn } from '@/lib/utils';
import { dashboard, home, login, register } from '@/routes';
import { dataDeletion, privacy, terms } from '@/routes/public';
import type { SharedProps } from '@/types';

/** Landing section anchors (nav + footer). On other pages they link back to the landing page. */
export const SECTIONS = [
    'features',
    'how',
    'pricing',
    'tutorials',
    'faq',
] as const;
export const TUTORIALS_PATH = '/tutorials';
/** Fallback when a page has no `support_email` prop (keep in sync with PublicPageController::SUPPORT_EMAIL). */
export const DEFAULT_SUPPORT_EMAIL = 'support@ecomaichat.com';

function sectionHref(id: string, onLanding: boolean): string {
    return onLanding ? `#${id}` : `${home.url()}#${id}`;
}

/** Local/Public Nav (Figma 33:2710): logo · section links · language · log in · start free. */
export function PublicNav({ onLanding = false }: { onLanding?: boolean }) {
    const t = useT();
    const { auth } = usePage<SharedProps>().props;
    const signedIn = Boolean(auth?.user);

    return (
        <header className="sticky top-0 z-30 border-b border-subtle bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
            <nav className="mx-auto flex h-[72px] w-full max-w-[1440px] items-center gap-6 px-4 sm:px-6 lg:px-20">
                <Link
                    href={home.url()}
                    aria-label={t('workspace.public.nav.home')}
                    className="shrink-0 rounded-md focus-visible:shadow-focus focus-visible:outline-none"
                >
                    <Logo />
                </Link>
                <ul className="mx-auto hidden items-center gap-8 lg:flex">
                    {SECTIONS.map((id) => (
                        <li key={id}>
                            <a
                                href={sectionHref(id, onLanding)}
                                className="text-label text-secondary transition-colors hover:text-primary"
                            >
                                {t(`workspace.public.nav.${id}`)}
                            </a>
                        </li>
                    ))}
                </ul>
                <div className="ms-auto flex items-center gap-3 lg:ms-0">
                    <LocaleSwitcher
                        size="sm"
                        className="hidden sm:inline-flex"
                    />
                    {signedIn ? (
                        <Button asChild size="sm">
                            <Link href={dashboard.url()}>
                                {t('workspace.public.nav.open_app')}
                                <ArrowRight aria-hidden />
                            </Link>
                        </Button>
                    ) : (
                        <>
                            <Link
                                href={login.url()}
                                className="hidden text-label text-primary hover:text-brand-text sm:inline"
                            >
                                {t('workspace.public.nav.sign_in')}
                            </Link>
                            <Button asChild size="sm">
                                <Link href={register.url()}>
                                    {t('workspace.public.nav.start')}
                                    <ArrowRight aria-hidden />
                                </Link>
                            </Button>
                        </>
                    )}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="ghost"
                                size="icon"
                                className="lg:hidden"
                                aria-label={t('workspace.public.nav.menu')}
                            >
                                <Menu />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-52">
                            {SECTIONS.map((id) => (
                                <DropdownMenuItem key={id} asChild>
                                    <a href={sectionHref(id, onLanding)}>
                                        {t(`workspace.public.nav.${id}`)}
                                    </a>
                                </DropdownMenuItem>
                            ))}
                            {signedIn ? null : (
                                <DropdownMenuItem asChild>
                                    <Link href={login.url()}>
                                        {t('workspace.public.nav.sign_in')}
                                    </Link>
                                </DropdownMenuItem>
                            )}
                            <div className="px-2 py-1.5 sm:hidden">
                                <LocaleSwitcher size="sm" />
                            </div>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </nav>
        </header>
    );
}

/** Local/Public Footer (Figma 33:2769): brand · product · support · legal · copyright. */
export function PublicFooter({
    supportEmail,
    onLanding = false,
}: {
    supportEmail: string;
    onLanding?: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const link =
        'text-body text-secondary transition-colors hover:text-primary';

    return (
        <footer className="border-t border-subtle bg-subtle">
            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-12 px-4 pt-16 pb-8 sm:px-6 lg:px-20">
                <div className="grid gap-10 md:grid-cols-[360px_1fr_1fr_1fr] md:gap-16">
                    <div className="flex flex-col gap-4">
                        <Logo />
                        <p className="text-body text-secondary">
                            {t('workspace.public.footer.tagline')}
                        </p>
                        <div className="flex gap-2">
                            {(
                                [
                                    'messenger',
                                    'instagram',
                                    'whatsapp',
                                    'tiktok',
                                ] as const
                            ).map((c) => (
                                <ChannelLogo key={c} channel={c} size={24} />
                            ))}
                        </div>
                    </div>
                    <FooterColumn title={t('workspace.public.footer.product')}>
                        <a
                            href={sectionHref('features', onLanding)}
                            className={link}
                        >
                            {t('workspace.public.footer.features')}
                        </a>
                        <a
                            href={sectionHref('pricing', onLanding)}
                            className={link}
                        >
                            {t('workspace.public.footer.pricing')}
                        </a>
                        <a
                            href={sectionHref('tutorials', onLanding)}
                            className={link}
                        >
                            {t('workspace.public.footer.tutorials')}
                        </a>
                        <Link href={register.url()} className={link}>
                            {t('workspace.public.footer.waitlist')}
                        </Link>
                    </FooterColumn>
                    <FooterColumn title={t('workspace.public.footer.support')}>
                        <a href={`mailto:${supportEmail}`} className={link}>
                            {t('workspace.public.footer.contact')}
                        </a>
                        <a
                            href={sectionHref('faq', onLanding)}
                            className={link}
                        >
                            {t('workspace.public.footer.help')}
                        </a>
                    </FooterColumn>
                    <FooterColumn title={t('workspace.public.footer.legal')}>
                        <Link href={privacy.url()} className={link}>
                            {t('workspace.public.footer.privacy')}
                        </Link>
                        <Link href={terms.url()} className={link}>
                            {t('workspace.public.footer.terms')}
                        </Link>
                        <Link href={dataDeletion.url()} className={link}>
                            {t('workspace.public.footer.data_deletion')}
                        </Link>
                    </FooterColumn>
                </div>
                <div className="flex flex-col gap-2 border-t border-default pt-8 text-caption text-secondary sm:flex-row sm:items-center sm:justify-between">
                    <p>
                        ©{' '}
                        {t('workspace.public.footer.copyright', {
                            year: localizeDigits(
                                String(new Date().getFullYear()),
                                locale,
                            ),
                        })}
                    </p>
                    <p>{t('workspace.public.footer.payments')}</p>
                </div>
            </div>
        </footer>
    );
}

function FooterColumn({
    title,
    children,
}: {
    title: string;
    children: React.ReactNode;
}) {
    return (
        <div className="flex flex-col gap-3">
            <p className="text-label-lg text-primary">{title}</p>
            {children}
        </div>
    );
}

/** Page frame used by every public page. */
export function PublicShell({
    supportEmail = DEFAULT_SUPPORT_EMAIL,
    onLanding = false,
    children,
}: {
    supportEmail?: string;
    onLanding?: boolean;
    children: React.ReactNode;
}) {
    return (
        <div className="flex min-h-svh flex-col bg-canvas text-primary">
            <PublicNav onLanding={onLanding} />
            <main id="main" className="flex-1">
                {children}
            </main>
            <PublicFooter supportEmail={supportEmail} onLanding={onLanding} />
        </div>
    );
}

/** "আইনি › প্রাইভেসি পলিসি" breadcrumb used on the legal and data deletion headers. */
export function LegalBreadcrumb({ current }: { current: string }) {
    const t = useT();

    return (
        <nav aria-label="breadcrumb">
            <ol className="flex items-center gap-1.5 text-body-sm text-secondary">
                <li>{t('workspace.public.legal.breadcrumb')}</li>
                <li aria-hidden>
                    <ChevronRight className="size-3.5" />
                </li>
                <li aria-current="page" className="text-primary">
                    {current}
                </li>
            </ol>
        </nav>
    );
}

/** Section heading block: overline + title + optional subtitle (Figma BN/Overline + BN/H1). */
export function SectionHeading({
    eyebrow,
    title,
    subtitle,
    className,
}: {
    eyebrow: string;
    title: string;
    subtitle?: string;
    className?: string;
}) {
    return (
        <div className={cn('flex max-w-[760px] flex-col gap-3', className)}>
            <p className="text-overline text-brand-text">{eyebrow}</p>
            <h2 className="text-h1 text-primary">{title}</h2>
            {subtitle ? (
                <p className="text-body-lg text-secondary">{subtitle}</p>
            ) : null}
        </div>
    );
}

/** Replaces `:email` in legal text with a mailto link. */
export function withEmail(text: string, email: string): React.ReactNode {
    const parts = text.split(':email');

    if (parts.length === 1) {
        return text;
    }

    return parts.flatMap((part, i) =>
        i === 0
            ? [part]
            : [
                  <a
                      key={i}
                      href={`mailto:${email}`}
                      className="font-medium text-link underline-offset-4 hover:underline"
                  >
                      {email}
                  </a>,
                  part,
              ],
    );
}
