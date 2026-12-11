import type { BadgeTone } from '@/components/ui/badge';
import type { RiskTier } from './types';

export const TIER_TONE: Record<RiskTier, 'success' | 'warning' | 'danger'> = {
    safe: 'success',
    caution: 'warning',
    new: 'warning',
    risky: 'danger',
    hold: 'danger',
};

export const TIER_BADGE: Record<RiskTier, BadgeTone> = {
    safe: 'success',
    caution: 'warning',
    new: 'warning',
    risky: 'danger',
    hold: 'solid-danger',
};

/** Subtle surface + border for a risk box (tokens only). */
export const TIER_BOX: Record<RiskTier, string> = {
    safe: 'border-success bg-success-subtle',
    caution: 'border-warning bg-warning-subtle',
    new: 'border-warning bg-warning-subtle',
    risky: 'border-danger bg-danger-subtle',
    hold: 'border-danger bg-danger-subtle',
};

export const TIER_TEXT: Record<RiskTier, string> = {
    safe: 'text-success-text',
    caution: 'text-warning-text',
    new: 'text-warning-text',
    risky: 'text-danger-text',
    hold: 'text-danger-text',
};

export function rateTone(
    rate: number | null,
): 'success' | 'warning' | 'danger' {
    if (rate === null) {
        return 'warning';
    }

    return rate >= 80 ? 'success' : rate >= 50 ? 'warning' : 'danger';
}
