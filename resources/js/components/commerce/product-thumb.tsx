import { ImageIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const TONES = [
    'bg-danger-subtle text-danger-text',
    'bg-info-subtle text-info-text',
    'bg-success-subtle text-success-text',
    'bg-warning-subtle text-warning-text',
    'bg-accent-subtle text-accent-text',
    'bg-brand-subtle text-brand-text',
];

/** Square product thumbnail; falls back to a tinted image glyph (as drawn in Figma). */
export function ProductThumb({
    url,
    seed = '',
    size = 'md',
    className,
}: {
    url?: string | null;
    seed?: string;
    size?: 'sm' | 'md' | 'lg';
    className?: string;
}) {
    const dim =
        size === 'sm'
            ? 'size-8 rounded-md'
            : size === 'lg'
              ? 'size-12 rounded-lg'
              : 'size-10 rounded-md';
    const tone =
        TONES[
            Array.from(seed, (c) => c.charCodeAt(0)).reduce(
                (a, n) => a + n,
                0,
            ) % TONES.length
        ];

    if (url) {
        return (
            <img
                src={url}
                alt=""
                className={cn(
                    dim,
                    'shrink-0 border border-subtle object-cover',
                    className,
                )}
                loading="lazy"
            />
        );
    }

    return (
        <span
            className={cn(
                dim,
                'flex shrink-0 items-center justify-center',
                tone,
                className,
            )}
        >
            <ImageIcon className="size-4" aria-hidden />
        </span>
    );
}
