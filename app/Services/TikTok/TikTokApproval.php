<?php

declare(strict_types=1);

namespace App\Services\TikTok;

use App\Models\Workspace;
use App\Support\Features;

/**
 * Honest availability of the two TikTok products for a workspace.
 *
 * - Comments need our developer app's "TikTok Accounts" scope (Accounts API Access Application Form, mandatory since
 *   2026-03-20). State comes from TIKTOK_ACCOUNTS_API_STATUS.
 * - DMs need the Business Messaging permission (intake form + Data Security & Privacy Review) AND the per-workspace
 *   feature flag `tiktok_dm` (default off). State comes from TIKTOK_BUSINESS_MESSAGING_STATUS.
 */
final class TikTokApproval
{
    public const string DM_FLAG = 'tiktok_dm';

    /** @return 'not_applied'|'pending'|'approved' */
    public static function commentsStatus(): string
    {
        return self::normalize((string) config('services.tiktok.accounts_api_status', 'pending'));
    }

    /** @return 'not_applied'|'pending'|'approved' */
    public static function dmReviewStatus(): string
    {
        return self::normalize((string) config('services.tiktok.business_messaging_status', 'pending'));
    }

    public static function dmFlagEnabled(Workspace|string|null $workspace = null): bool
    {
        return Features::enabled(self::DM_FLAG, $workspace);
    }

    /** DMs are live for this workspace only when TikTok approved the app AND the flag is on. */
    public static function dmEnabled(Workspace|string|null $workspace = null): bool
    {
        return self::dmReviewStatus() === 'approved' && self::dmFlagEnabled($workspace);
    }

    /** @return 'not_applied'|'pending'|'approved' */
    private static function normalize(string $v): string
    {
        return match (strtolower(trim($v))) {
            'approved', 'live', 'true', '1' => 'approved',
            'not_applied', 'none', 'false', '0', '' => 'not_applied',
            default => 'pending',
        };
    }
}
