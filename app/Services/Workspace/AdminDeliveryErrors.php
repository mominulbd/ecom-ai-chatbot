<?php

declare(strict_types=1);

namespace App\Services\Workspace;

/**
 * Plain-language explanations of Meta send error codes for the admin "delivery failures" console
 * (Figma 36:45592). Keys: "code/subcode" (most specific), then "subcode", then "code".
 * `advice` drives the chip: retry | dont_retry | template_only | human_agent | notify_tenant | manual_check | auto_retry.
 */
final class AdminDeliveryErrors
{
    /** @var array<array-key, array{0: string, 1: string, 2: string}> [title, explanation, advice]; PHP stores numeric codes as int keys */
    private const array COMMON = [
        '4' => ['App-level rate limit', 'App-level rate limit reached. Sends resume automatically once the window resets.', 'auto_retry'],
        '32' => ['Page-level rate limit', 'Too many calls for this Page in a short time. Retry later.', 'auto_retry'],
        '613' => ['Endpoint rate limit', 'Rate limit reached for this endpoint. Retry later.', 'auto_retry'],
        '190' => ['Access token expired', 'The token is invalid or expired (password change, removed admin or revoked permission). The tenant must reconnect the channel.', 'notify_tenant'],
        '102' => ['Session key invalid', 'The tenant must reconnect the channel.', 'notify_tenant'],
        '200' => ['Missing permission', 'The token lacks a required permission (pages_messaging / instagram_manage_messages).', 'notify_tenant'],
        '10' => ['Permission denied', 'Meta denied this message (often outside the allowed messaging window).', 'dont_retry'],
        '100' => ['Invalid parameter', 'Bad recipient id, unsupported attachment or malformed payload.', 'dont_retry'],
        '368' => ['Account temporarily blocked', 'The account is temporarily blocked for policy violations.', 'dont_retry'],
        'unknown' => ['Send result unknown (timeout, no idempotency key)', 'Do NOT blindly retry — the customer may already have the message. Check the thread first.', 'manual_check'],
    ];

    /** @var array<string, array<array-key, array{0: string, 1: string, 2: string}>> */
    private const array BY_CHANNEL = [
        'messenger' => [
            '10/2018278' => ['Outside the 24 h window, no valid tag', 'Use the HUMAN_AGENT tag (up to 7 days) for human replies only.', 'human_agent'],
            '10/2018300' => ['Another app owns this thread', 'Meta Business Agent (or another app) owns this thread. Fix Page conversation routing.', 'notify_tenant'],
            '551' => ['Person not available', 'The customer blocked the Page, deactivated or restricted messaging.', 'dont_retry'],
            '100/2018001' => ['No matching user', 'The PSID no longer exists or belongs to another Page.', 'dont_retry'],
        ],
        'instagram' => [
            '100/2534037' => ['Another app owns this Instagram thread', 'Meta Business Agent owns this thread; change the account\'s conversation routing.', 'notify_tenant'],
            '10/2534022' => ['Outside the 24 h window', 'Outside the 24-hour messaging window for Instagram.', 'human_agent'],
            '200/2534041' => ['User has not enabled "Allow access to messages"', 'The merchant must switch on message access in Instagram settings.', 'notify_tenant'],
        ],
        'whatsapp' => [
            '131049' => ['Meta chose not to deliver (marketing ecosystem limit)', 'Not a bug. Meta limits marketing templates per user. Retry later or switch to a utility template.', 'dont_retry'],
            '131047' => ['Re-engagement: more than 24 h since customer\'s last message', 'Free-form replies are blocked outside the 24 h window. Send an approved template instead.', 'template_only'],
            '130429' => ['Rate limit hit (throughput)', 'Too many messages per second for this number. Auto-retried with back-off.', 'auto_retry'],
            '131056' => ['Pair rate limit', 'Too many messages to the same customer in a short time (about 1 per 6 s).', 'auto_retry'],
            '131026' => ['Message undeliverable', 'The number is not on WhatsApp, has not accepted the latest terms, or runs an old app.', 'dont_retry'],
            '131048' => ['Spam rate limit', 'Too many messages were blocked or reported. Quality rating is at risk.', 'dont_retry'],
            '131042' => ['Payment problem on the WhatsApp account', 'No valid payment method or credit line on the WABA.', 'notify_tenant'],
            '132001' => ['Template missing or not approved', 'The template does not exist or is not approved in this language.', 'notify_tenant'],
            '470' => ['Re-engagement required', 'More than 24 hours since the customer\'s last message.', 'template_only'],
        ],
    ];

    /**
     * @return array{title: string, explanation: string, advice: string, retryable: bool}
     */
    public static function explain(string $channelType, ?string $errorCode): array
    {
        $code = trim((string) $errorCode) === '' ? 'unknown' : trim((string) $errorCode);
        $parts = array_values(array_filter(preg_split('#[/:\#.\s-]+#', $code) ?: []));
        $candidates = isset($parts[1]) ? [$parts[0].'/'.$parts[1], $parts[1], $parts[0]] : [$parts[0] ?? $code];
        $table = self::BY_CHANNEL[$channelType === 'fb_comments' ? 'messenger' : $channelType] ?? [];

        foreach ($candidates as $key) {
            $hit = $table[$key] ?? self::COMMON[$key] ?? null;
            if ($hit !== null) {
                return ['title' => $hit[0], 'explanation' => $hit[1], 'advice' => $hit[2], 'retryable' => in_array($hit[2], ['retry', 'auto_retry'], true)];
            }
        }

        return ['title' => 'Unrecognised error', 'explanation' => 'No explanation on file for this code yet. Check the Meta error reference.', 'advice' => 'manual_check', 'retryable' => false];
    }
}
