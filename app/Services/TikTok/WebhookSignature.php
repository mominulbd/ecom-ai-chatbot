<?php

declare(strict_types=1);

namespace App\Services\TikTok;

/**
 * TikTok webhook signature (TikTok API for Business, "Webhook verification",
 * https://business-api.tiktok.com/portal/docs/webhook-verification/v1.3, read 2026-12-11):
 *
 * - Header `TikTok-Signature: t=<unix seconds>,s=<hex>`.
 * - Signed payload = "<t>" + "." + <request body>; HMAC-SHA256 with the developer app secret, hex encoded.
 * - Compare, then reject when now - t exceeds the tolerated delay (TikTok's sample uses 5 s; we default to 300 s,
 *   configurable via TIKTOK_WEBHOOK_TOLERANCE, and also reject timestamps far in the future).
 *
 * We sign the raw body bytes exactly as received (TikTok's Node sample re-stringifies the parsed JSON, which equals
 * the raw body for their compact payloads). Chatwoot's production integration also signs the raw body.
 */
final class WebhookSignature
{
    /**
     * @return array{t: int, s: string}|null
     */
    public static function parse(?string $header): ?array
    {
        if ($header === null || trim($header) === '') {
            return null;
        }
        $parts = [];
        foreach (explode(',', $header) as $pair) {
            [$k, $v] = array_pad(explode('=', trim($pair), 2), 2, null);
            if ($k !== null && $v !== null) {
                $parts[strtolower(trim($k))] = trim($v);
            }
        }
        if (! isset($parts['t'], $parts['s']) || ! ctype_digit($parts['t']) || $parts['s'] === '') {
            return null;
        }

        return ['t' => (int) $parts['t'], 's' => strtolower($parts['s'])];
    }

    public static function sign(string $body, int $timestamp, string $secret): string
    {
        return hash_hmac('sha256', $timestamp.'.'.$body, $secret);
    }

    public static function header(string $body, string $secret, ?int $timestamp = null): string
    {
        $t = $timestamp ?? time();

        return 't='.$t.',s='.self::sign($body, $t, $secret);
    }

    public static function verify(?string $header, string $body, string $secret, int $tolerance = 300, ?int $now = null): bool
    {
        if ($secret === '') {
            return false;
        }
        $parsed = self::parse($header);
        if ($parsed === null) {
            return false;
        }
        if (! hash_equals(self::sign($body, $parsed['t'], $secret), $parsed['s'])) {
            return false;
        }
        $delay = ($now ?? time()) - $parsed['t'];

        return $delay <= $tolerance && $delay >= -60;
    }
}
