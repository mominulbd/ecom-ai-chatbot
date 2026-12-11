import type { InertiaLinkProps } from '@inertiajs/react';
import { clsx } from 'clsx';
import type { ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge must know our Figma type scale (`text-h1`, `text-label` …) and the token colours
 * (`text-primary`, `text-success-text` …); otherwise it treats a size and a colour as the same group
 * and drops one of them when merging.
 */
const twMerge = extendTailwindMerge({
    extend: {
        classGroups: {
            'font-size': [
                {
                    text: [
                        'display',
                        'h1',
                        'h2',
                        'h3',
                        'h4',
                        'title',
                        'body-lg',
                        'body',
                        'body-sm',
                        'label-lg',
                        'label',
                        'label-sm',
                        'caption',
                        'overline',
                        '11',
                        '13',
                    ],
                },
            ],
            shadow: [{ shadow: ['focus', 'focus-danger'] }],
        },
    },
});

export function cn(...inputs: ClassValue[]): string {
    return twMerge(clsx(inputs));
}

export function toUrl(url: NonNullable<InertiaLinkProps['href']>): string {
    return typeof url === 'string' ? url : url.url;
}

/** Initials for avatars; works for Bangla and Latin names. */
export function initials(name: string | null | undefined, max = 2): string {
    if (!name) {
        return '?';
    }

    const parts = name.trim().split(/\s+/).filter(Boolean);

    if (parts.length === 0) {
        return '?';
    }

    // Bangla: one grapheme cluster ("রা") reads better than two first letters.
    if (/[ঀ-৿]/.test(parts[0])) {
        const seg = new Intl.Segmenter('bn', { granularity: 'grapheme' });
        const first = [...seg.segment(parts[0])][0]?.segment ?? '';

        return first;
    }

    return parts
        .slice(0, max)
        .map((p) => Array.from(p)[0] ?? '')
        .join('')
        .toUpperCase();
}

/** Only same-origin relative paths (prevents open redirects via ?next=). */
export function safeRedirectPath(
    value: string | null | undefined,
    fallback = '/',
): string {
    if (
        !value ||
        !value.startsWith('/') ||
        value.startsWith('//') ||
        value.startsWith('/\\')
    ) {
        return fallback;
    }

    return value;
}
