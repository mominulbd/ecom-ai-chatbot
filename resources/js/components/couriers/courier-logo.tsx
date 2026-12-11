import { cn } from '@/lib/utils';
import type { CourierCode } from './types';

/** Official wordmarks exported from Figma "00 Brand logos" (95:87) into public/images/brands. */
const WORDMARK: Partial<Record<CourierCode, string>> = {
    steadfast: '/images/brands/steadfast.svg',
    pathao: '/images/brands/pathao.svg',
    carrybee: '/images/brands/carrybee.svg',
    redx: '/images/brands/redx.svg',
    paperfly: '/images/brands/paperfly.svg',
    ecourier: '/images/brands/ecourier.svg',
    delivery_tiger: '/images/brands/deliverytiger.svg',
    bdcourier: '/images/brands/bdcourier.svg',
};

/** Square app icons (Figma courier history panel 100:6634). */
const ICON: Partial<Record<CourierCode, string>> = {
    steadfast: '/images/brands/steadfast-icon.png',
    pathao: '/images/brands/pathao-icon.png',
    carrybee: '/images/brands/carrybee-icon.png',
    redx: '/images/brands/redx-icon.png',
    paperfly: '/images/brands/paperfly-icon.png',
    ecourier: '/images/brands/ecourier-icon.png',
};

const SQUARE: CourierCode[] = ['bdcourier', 'delivery_tiger'];

const SIZES = {
    xl: 'h-10 w-[88px]',
    lg: 'h-8 w-[70px]',
    md: 'h-6 w-[53px]',
    sm: 'h-5 w-11',
} as const;

const SQUARE_SIZES = {
    xl: 'size-10',
    lg: 'size-8',
    md: 'size-6',
    sm: 'size-5',
    xs: 'size-[18px]',
} as const;

/**
 * Courier wordmark on a white plate (logos keep their brand colours in dark mode too).
 * `variant="icon"` renders the square app icon (history / booking rows).
 */
export function CourierLogo({
    courier,
    name,
    size = 'xl',
    variant = 'wordmark',
    className,
}: {
    courier: CourierCode;
    name: string;
    size?: keyof typeof SIZES | 'xs';
    variant?: 'wordmark' | 'icon';
    className?: string;
}) {
    const square =
        variant === 'icon' || SQUARE.includes(courier) || size === 'xs';
    const src =
        variant === 'icon'
            ? (ICON[courier] ?? WORDMARK[courier])
            : WORDMARK[courier];
    const box = square ? SQUARE_SIZES[size] : SIZES[size as keyof typeof SIZES];

    if (!src) {
        return (
            <span
                className={cn(
                    'flex shrink-0 items-center justify-center rounded-md bg-brand-subtle text-label text-brand-text',
                    square
                        ? SQUARE_SIZES[size]
                        : SQUARE_SIZES[size === 'xl' ? 'xl' : 'lg'],
                    className,
                )}
                aria-hidden
            >
                {name.slice(0, 1)}
            </span>
        );
    }

    return (
        <span
            className={cn(
                'flex shrink-0 items-center justify-center overflow-hidden border border-default bg-white',
                square && variant === 'icon'
                    ? 'rounded-md border-0'
                    : 'rounded-md',
                size === 'xs' ? 'rounded-xs' : '',
                box,
                className,
            )}
        >
            <img
                src={src}
                alt={name}
                className="size-full object-contain"
                loading="lazy"
            />
        </span>
    );
}
