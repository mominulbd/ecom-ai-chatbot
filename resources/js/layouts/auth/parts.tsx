import { Link } from '@inertiajs/react';
import * as React from 'react';
import { buttonVariants } from '@/components/ui/button';
import { OrDivider } from '@/components/ui/separator';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { redirect as googleRedirect } from '@/routes/auth/google';

/** Card heading: H2 title + Body/Medium description (text/secondary), optional 56px status icon circle. */
export function AuthHeader({
    title,
    description,
    icon,
    tone = 'brand',
}: {
    title: React.ReactNode;
    description?: React.ReactNode;
    icon?: React.ReactNode;
    tone?: 'brand' | 'success' | 'danger' | 'warning';
}) {
    return (
        <div className="flex flex-col gap-2">
            {icon ? (
                <span
                    className={cn(
                        'mb-2 flex size-14 items-center justify-center rounded-full [&_svg]:size-6',
                        tone === 'brand' && 'bg-brand-subtle text-brand-text',
                        tone === 'success' &&
                            'bg-success-subtle text-success-text',
                        tone === 'danger' &&
                            'bg-danger-subtle text-danger-text',
                        tone === 'warning' &&
                            'bg-warning-subtle text-warning-text',
                    )}
                    aria-hidden
                >
                    {icon}
                </span>
            ) : null}
            <h1 className="text-h2 text-primary">{title}</h1>
            {description ? (
                <p className="text-body text-secondary">{description}</p>
            ) : null}
        </div>
    );
}

/** Official Google "G" (Figma 01 Auth `Local/Google Button` 33:9570). */
export function GoogleMark({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 18 18"
            className={cn('size-[18px] shrink-0', className)}
            aria-hidden
        >
            <path
                d="M16.3541 7.53113H15.75V7.5H9V10.5H13.2386C12.6203 12.2464 10.9586 13.5 9 13.5C6.51487 13.5 4.5 11.4851 4.5 9C4.5 6.51487 6.51487 4.5 9 4.5C10.1471 4.5 11.1908 4.93275 11.9854 5.63962L14.1068 3.51825C12.7673 2.26987 10.9755 1.5 9 1.5C4.85812 1.5 1.5 4.85812 1.5 9C1.5 13.1419 4.85812 16.5 9 16.5C13.1419 16.5 16.5 13.1419 16.5 9C16.5 8.49713 16.4482 8.00625 16.3541 7.53113Z"
                fill="#FFC107"
            />
            <path
                d="M2.36475 5.50912L4.82888 7.31625C5.49563 5.6655 7.11038 4.5 9 4.5C10.1471 4.5 11.1908 4.93275 11.9854 5.63962L14.1068 3.51825C12.7673 2.26987 10.9755 1.5 9 1.5C6.11925 1.5 3.621 3.12637 2.36475 5.50912Z"
                fill="#FF3D00"
            />
            <path
                d="M9 16.5C10.9372 16.5 12.6975 15.7586 14.0284 14.553L11.7071 12.5887C10.9288 13.1806 9.9778 13.5008 9 13.5C7.04925 13.5 5.39287 12.2561 4.76887 10.5203L2.32313 12.4046C3.56438 14.8335 6.08512 16.5 9 16.5Z"
                fill="#4CAF50"
            />
            <path
                d="M16.3541 7.53113H15.75V7.5H9V10.5H13.2386C12.9428 11.3312 12.41 12.0574 11.706 12.5891L11.7071 12.5884L14.0284 14.5526C13.8641 14.7019 16.5 12.75 16.5 9C16.5 8.49713 16.4482 8.00625 16.3541 7.53113Z"
                fill="#1976D2"
            />
        </svg>
    );
}

/**
 * Google Button — 44px, bg/surface, 1px border/strong, radius 8, 18px G + Label/Large. Full page
 * navigation to /auth/google/redirect (Socialite), not an Inertia visit.
 */
export function GoogleButton() {
    const t = useT();

    return (
        <>
            <a
                href={googleRedirect.url()}
                className={cn(
                    buttonVariants({
                        variant: 'secondary',
                        size: 'md',
                        block: true,
                    }),
                    'h-11 gap-2.5',
                )}
            >
                <GoogleMark />
                {t('core.auth.google')}
            </a>
            <OrDivider>{t('core.auth.or')}</OrDivider>
        </>
    );
}

/** Centered "prompt + link" row below the form (e.g. "নতুন? ফ্রি অ্যাকাউন্ট খুলুন"). */
export function AuthPrompt({
    text,
    linkLabel,
    href,
    method,
}: {
    text: React.ReactNode;
    linkLabel: React.ReactNode;
    href: string;
    method?: 'post';
}) {
    return (
        <p className="text-center text-body text-secondary">
            {text}{' '}
            <Link
                href={href}
                method={method}
                as={method ? 'button' : 'a'}
                className="rounded-xs text-label-lg text-link outline-none hover:underline focus-visible:shadow-focus"
            >
                {linkLabel}
            </Link>
        </p>
    );
}

/** Text link styled per Figma (Label/Medium, text/link). */
export function AuthLink({
    className,
    ...props
}: React.ComponentProps<typeof Link>) {
    return (
        <Link
            className={cn(
                'rounded-xs text-label text-link outline-none hover:underline focus-visible:shadow-focus',
                className,
            )}
            {...props}
        />
    );
}

export type Strength = 0 | 1 | 2 | 3 | 4;

/** 0 empty · 1 weak · 2 fair · 3 good · 4 strong (length, digits, case, symbols). */
export function passwordStrength(pw: string): Strength {
    if (!pw) {
        return 0;
    }

    let score = 0;

    if (pw.length >= 8) {
        score++;
    }

    if (pw.length >= 12) {
        score++;
    }

    if (/\d/.test(pw) && /[a-zA-Z]/.test(pw)) {
        score++;
    }

    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) {
        score++;
    }

    if (/[^A-Za-z0-9]/.test(pw)) {
        score++;
    }

    return Math.max(1, Math.min(4, score)) as Strength;
}

/**
 * Password Strength — Figma 01 Auth local component 33:9653: 4 × 4px segments (gap 4), filled with
 * danger / warning / success by level, plus a Caption message in the matching status text colour.
 */
export function PasswordStrength({
    password,
    id,
}: {
    password: string;
    id?: string;
}) {
    const t = useT();
    const level = passwordStrength(password);

    if (!level) {
        return null;
    }

    const key = (['', 'weak', 'fair', 'good', 'strong'] as const)[level];
    const fill =
        level === 1 ? 'bg-danger' : level === 2 ? 'bg-warning' : 'bg-success';
    const text =
        level === 1
            ? 'text-danger-text'
            : level === 2
              ? 'text-warning-text'
              : 'text-success-text';

    return (
        <div id={id} className="flex flex-col gap-1.5" aria-live="polite">
            <div
                className="flex gap-1"
                role="meter"
                aria-label={t('core.auth.strength.label')}
                aria-valuemin={0}
                aria-valuemax={4}
                aria-valuenow={level}
            >
                {[1, 2, 3, 4].map((i) => (
                    <span
                        key={i}
                        className={cn(
                            'h-1 flex-1 rounded-full',
                            i <= level ? fill : 'bg-muted',
                        )}
                    />
                ))}
            </div>
            <p className={cn('text-caption', text)}>
                {t(`core.auth.strength.${key}`)}
            </p>
        </div>
    );
}

/** Countdown for resend buttons ("আবার পাঠান ০০:৪৫"). Returns remaining seconds and a restart fn. */
export function useCountdown(seconds: number, startImmediately = false) {
    const [left, setLeft] = React.useState(startImmediately ? seconds : 0);

    React.useEffect(() => {
        if (left <= 0) {
            return;
        }

        const id = window.setTimeout(() => setLeft((l) => l - 1), 1000);

        return () => window.clearTimeout(id);
    }, [left]);

    return { left, restart: () => setLeft(seconds) };
}
