import { MessageCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Logo — Figma 01 Auth `Local/Logo` 33:9569: 28px rounded tile with a message-circle glyph
 * + "Ecom AI Chat" (Inter Semi Bold 16). `tone="onBrand"` = white tile on the indigo brand panel.
 */
export function Logo({
    tone = 'default',
    showName = true,
    className,
}: {
    tone?: 'default' | 'onBrand';
    showName?: boolean;
    className?: string;
}) {
    return (
        <span className={cn('inline-flex items-center gap-2', className)}>
            <span
                className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-md',
                    tone === 'onBrand'
                        ? 'bg-white text-brand'
                        : 'bg-brand text-on-brand',
                )}
            >
                <MessageCircle
                    className="size-4"
                    strokeWidth={2.25}
                    aria-hidden
                />
            </span>
            {showName ? (
                <span
                    className={cn(
                        'font-sans text-[16px] leading-6 font-semibold tracking-[-0.01em]',
                        tone === 'onBrand' ? 'text-white' : 'text-primary',
                    )}
                    lang="en"
                >
                    Ecom AI Chat
                </span>
            ) : null}
        </span>
    );
}

/** Workspace mark: initials (or logo) on brand/primary, radius 8. Sizes 32 (switcher) / 40 (collapsed). */
export function WorkspaceMark({
    name,
    logoUrl,
    size = 32,
    className,
}: {
    name: string;
    logoUrl?: string | null;
    size?: 32 | 40 | 28;
    className?: string;
}) {
    const letters = name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => Array.from(w)[0]?.toUpperCase() ?? '')
        .join('');

    return (
        <span
            className={cn(
                'flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-brand text-on-brand',
                size === 40
                    ? 'size-10 text-label-lg'
                    : size === 28
                      ? 'size-7 text-label-sm'
                      : 'size-8 text-label',
                className,
            )}
            aria-hidden
        >
            {logoUrl ? (
                <img src={logoUrl} alt="" className="size-full object-cover" />
            ) : (
                letters
            )}
        </span>
    );
}
