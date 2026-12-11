import * as AvatarPrimitive from '@radix-ui/react-avatar';
import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn, initials } from '@/lib/utils';
import { ChannelLogo } from './channel-icon';
import type { ChannelKind } from './channel-icon';

/**
 * Avatar — Figma 11:647. XS 20 · Sm 24 · Md 32 · Lg 40 · XL 56. Initials on brand/primary-subtle in
 * brand/primary-text (Label/Small → Label/Medium → Label/Large → H4). Optional channel badge (bottom-right)
 * or online status dot, both ringed with bg/surface.
 */
export const avatarVariants = cva('relative inline-flex shrink-0 select-none', {
    variants: {
        size: {
            xs: 'size-5 text-label-sm',
            sm: 'size-6 text-label-sm',
            md: 'size-8 text-label',
            lg: 'size-10 text-label-lg',
            xl: 'size-14 text-h4',
        },
    },
    defaultVariants: { size: 'md' },
});

const CHANNEL_SIZE = { xs: 10, sm: 12, md: 14, lg: 16, xl: 20 } as const;
const STATUS_SIZE = { xs: 'size-1.5', sm: 'size-2', md: 'size-2.5', lg: 'size-3', xl: 'size-3.5' } as const;

/** Rotating subtle tones (Avatar Group uses brand, accent and info). */
const TONES = [
    'bg-brand-subtle text-brand-text',
    'bg-accent-subtle text-accent-text',
    'bg-info-subtle text-info-text',
    'bg-success-subtle text-success-text',
    'bg-warning-subtle text-warning-text',
] as const;

function toneFor(seed: string | null | undefined): string {
    let h = 0;

    for (const ch of seed ?? '') {
        h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    }

    return TONES[h % TONES.length];
}

export type AvatarSize = NonNullable<VariantProps<typeof avatarVariants>['size']>;

export interface AvatarProps extends VariantProps<typeof avatarVariants> {
    name?: string | null;
    src?: string | null;
    channel?: ChannelKind | (string & {}) | null;
    status?: 'online' | 'away' | 'offline' | null;
    shape?: 'circle' | 'square';
    /** `brand` (Figma default) or `auto` (stable colour per name, for lists of customers). */
    tone?: 'brand' | 'auto';
    /** Ring colour behind the channel/status overlay (use `ring-sidebar` on the dark sidebar). */
    ringClassName?: string;
    className?: string;
}

export function Avatar({ name, src, size = 'md', channel, status, shape = 'circle', tone = 'brand', ringClassName = 'ring-surface', className }: AvatarProps) {
    const s = size ?? 'md';

    return (
        <span className={cn(avatarVariants({ size }), className)}>
            <AvatarPrimitive.Root
                className={cn('flex size-full items-center justify-center overflow-hidden', shape === 'circle' ? 'rounded-full' : 'rounded-md')}
            >
                {src ? <AvatarPrimitive.Image src={src} alt={name ?? ''} className="size-full object-cover" /> : null}
                <AvatarPrimitive.Fallback
                    delayMs={src ? 400 : 0}
                    className={cn(
                        'flex size-full items-center justify-center leading-none',
                        tone === 'auto' ? toneFor(name) : 'bg-brand-subtle text-brand-text',
                    )}
                >
                    {initials(name)}
                </AvatarPrimitive.Fallback>
            </AvatarPrimitive.Root>
            {channel ? (
                <span className={cn('absolute -end-0.5 -bottom-0.5 rounded-full ring-2', ringClassName)}>
                    <ChannelLogo channel={channel} size={CHANNEL_SIZE[s]} />
                </span>
            ) : null}
            {status && !channel ? (
                <span
                    className={cn(
                        'absolute end-0 bottom-0 rounded-full ring-2',
                        ringClassName,
                        STATUS_SIZE[s],
                        status === 'online' && 'bg-success',
                        status === 'away' && 'bg-warning',
                        status === 'offline' && 'bg-fg-disabled',
                    )}
                />
            ) : null}
        </span>
    );
}

/** Avatar Group — Figma 11:649: −8px overlap, 2px bg/surface ring, "+N" on bg/muted. */
export function AvatarGroup({
    people,
    max = 3,
    size = 'md',
    className,
    formatCount = (n) => `+${n}`,
}: {
    people: { name: string; src?: string | null }[];
    max?: number;
    size?: AvatarSize;
    className?: string;
    formatCount?: (n: number) => React.ReactNode;
}) {
    const shown = people.slice(0, max);
    const rest = people.length - shown.length;

    return (
        <div className={cn('flex items-center -space-x-2', className)}>
            {shown.map((p, i) => (
                <Avatar key={`${p.name}-${i}`} name={p.name} src={p.src} size={size} tone="auto" className="rounded-full ring-2 ring-surface" />
            ))}
            {rest > 0 ? (
                <span className={cn(avatarVariants({ size }), 'items-center justify-center rounded-full bg-muted text-label-sm text-secondary ring-2 ring-surface')}>
                    {formatCount(rest)}
                </span>
            ) : null}
        </div>
    );
}

export type { ChannelKind };
