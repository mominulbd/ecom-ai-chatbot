import { Link } from '@inertiajs/react';
import type * as React from 'react';
import { LocaleSwitcher } from '@/components/shell/locale-switcher';
import { Logo } from '@/components/shell/logo';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';

export type OnboardingLayoutProps = {
    children: React.ReactNode;
    /** 1-based current step. */
    step?: number;
    totalSteps?: number;
    /** Step name shown after "ধাপ ১/৭ ·". */
    stepLabel?: React.ReactNode;
    /** "পরে করব" target (hidden when absent). */
    skipHref?: string;
    /** Content width: 'wide' 1080 (Welcome two-column) or 'narrow' 640. */
    width?: 'wide' | 'narrow';
};

/**
 * Onboarding layout — Figma 02 Onboarding (Welcome 33:44663): 64px top bar on bg/surface with the logo,
 * centred "ধাপ ১/৭ · …" caption over a segmented progress (7 × 24px bars, brand for done/current),
 * language switch + "পরে করব" ghost link; content centred on bg/canvas with 48px top padding.
 */
export default function OnboardingLayout({
    children,
    step,
    totalSteps = 7,
    stepLabel,
    skipHref,
    width = 'wide',
}: OnboardingLayoutProps) {
    const t = useT();

    return (
        <div className="flex min-h-dvh flex-col bg-canvas">
            <header className="sticky top-0 z-30 grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-4 border-b border-default bg-surface px-4 sm:px-8">
                <Logo className="justify-self-start" showName />
                {step ? (
                    <div
                        className="flex flex-col items-center gap-1.5"
                        aria-label={t('core.onboarding.step_of', {
                            current: step,
                            total: totalSteps,
                        })}
                    >
                        <span className="text-caption text-secondary">
                            {t('core.onboarding.step_of', {
                                current: step,
                                total: totalSteps,
                            })}
                            {stepLabel ? <> · {stepLabel}</> : null}
                        </span>
                        <span className="flex gap-1" aria-hidden>
                            {Array.from({ length: totalSteps }, (_, i) => (
                                <span
                                    key={i}
                                    className={cn(
                                        'h-1 w-6 rounded-full',
                                        i < step ? 'bg-brand' : 'bg-muted',
                                    )}
                                />
                            ))}
                        </span>
                    </div>
                ) : (
                    <span />
                )}
                <div className="flex items-center gap-3 justify-self-end">
                    <LocaleSwitcher className="hidden sm:inline-flex" />
                    {skipHref ? (
                        <Link
                            href={skipHref}
                            className="rounded-md px-3 py-1.5 text-label text-primary outline-none hover:bg-hover focus-visible:shadow-focus"
                        >
                            {t('core.onboarding.skip')}
                        </Link>
                    ) : null}
                </div>
            </header>
            <main
                id="content"
                className={cn(
                    'mx-auto flex w-full flex-1 flex-col gap-6 px-4 py-8 sm:py-12',
                    width === 'wide' ? 'max-w-[1080px]' : 'max-w-[640px]',
                )}
            >
                {children}
            </main>
        </div>
    );
}
