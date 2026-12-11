<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Settings;

use App\Models\Membership;

/**
 * Per-member notification preferences (`workspace_user.notification_preferences`): event × channel + quiet hours.
 *
 *     NotificationPreferences::allows($membership, 'handoff', 'email');   // used by App\Notifications\* via()
 *
 * Critical events (AI replies exhausted, channel needs reauth) always reach in-app. SMS is only offered for the
 * events in SMS_EVENTS (null = not available for that event).
 */
final class NotificationPreferences
{
    public const array CHANNELS = ['in_app', 'email', 'push', 'sms'];

    /** Event keys grouped as on Figma 33:53582 (group => events). */
    public const array GROUPS = [
        'conversations' => ['chat_assigned', 'customer_waiting', 'handoff', 'mention'],
        'orders' => ['new_order', 'order_cancelled', 'risky_order'],
        'team' => ['invite_accepted'],
        'billing' => ['ai_usage_80', 'ai_exhausted', 'billing_reminder', 'wa_free_tier'],
        'channels' => ['channel_reauth', 'weekly_report'],
    ];

    public const array CRITICAL = ['ai_exhausted', 'channel_reauth'];

    public const array SMS_EVENTS = ['ai_exhausted', 'billing_reminder', 'channel_reauth'];

    /** @var array<string, array{in_app: bool, email: bool, push: bool, sms: bool|null}> */
    private const array DEFAULTS = [
        'chat_assigned' => ['in_app' => true, 'email' => true, 'push' => true, 'sms' => null],
        'customer_waiting' => ['in_app' => true, 'email' => false, 'push' => true, 'sms' => null],
        'handoff' => ['in_app' => true, 'email' => false, 'push' => true, 'sms' => null],
        'mention' => ['in_app' => true, 'email' => true, 'push' => true, 'sms' => null],
        'new_order' => ['in_app' => true, 'email' => false, 'push' => true, 'sms' => null],
        'order_cancelled' => ['in_app' => true, 'email' => true, 'push' => false, 'sms' => null],
        'risky_order' => ['in_app' => true, 'email' => true, 'push' => true, 'sms' => null],
        'invite_accepted' => ['in_app' => true, 'email' => true, 'push' => false, 'sms' => null],
        'ai_usage_80' => ['in_app' => true, 'email' => true, 'push' => true, 'sms' => null],
        'ai_exhausted' => ['in_app' => true, 'email' => true, 'push' => true, 'sms' => true],
        'billing_reminder' => ['in_app' => true, 'email' => true, 'push' => false, 'sms' => true],
        'wa_free_tier' => ['in_app' => true, 'email' => true, 'push' => false, 'sms' => null],
        'channel_reauth' => ['in_app' => true, 'email' => true, 'push' => true, 'sms' => true],
        'weekly_report' => ['in_app' => false, 'email' => true, 'push' => false, 'sms' => null],
    ];

    /**
     * @return array{events: array<string, array{in_app: bool, email: bool, push: bool, sms: bool|null}>, quiet_hours: array{enabled: bool, from: string, to: string, allow_critical: bool}}
     */
    public static function defaults(): array
    {
        return [
            'events' => self::DEFAULTS,
            'quiet_hours' => ['enabled' => true, 'from' => '23:00', 'to' => '08:00', 'allow_critical' => true],
        ];
    }

    /**
     * Stored preferences merged over the defaults.
     *
     * @return array{events: array<string, array{in_app: bool, email: bool, push: bool, sms: bool|null}>, quiet_hours: array{enabled: bool, from: string, to: string, allow_critical: bool}}
     */
    public static function for(Membership $membership): array
    {
        $stored = self::decode($membership->getAttribute('notification_preferences'));

        return self::merge(self::defaults(), $stored);
    }

    public static function allows(Membership $membership, string $event, string $channel): bool
    {
        if ($channel === 'in_app' && in_array($event, self::CRITICAL, true)) {
            return true;
        }

        return (bool) (self::for($membership)['events'][$event][$channel] ?? false);
    }

    /**
     * @param  array<string, mixed>  $base
     * @param  array<string, mixed>  $input
     * @return array{events: array<string, array{in_app: bool, email: bool, push: bool, sms: bool|null}>, quiet_hours: array{enabled: bool, from: string, to: string, allow_critical: bool}}
     */
    public static function merge(array $base, array $input): array
    {
        foreach ((array) ($input['events'] ?? []) as $event => $channels) {
            if (! isset($base['events'][$event]) || ! is_array($channels)) {
                continue;
            }

            foreach (self::CHANNELS as $channel) {
                if (! array_key_exists($channel, $channels)) {
                    continue;
                }

                if ($channel === 'sms' && ! in_array($event, self::SMS_EVENTS, true)) {
                    continue;
                }

                $base['events'][$event][$channel] = (bool) $channels[$channel];
            }

            if (in_array($event, self::CRITICAL, true)) {
                $base['events'][$event]['in_app'] = true;
            }
        }

        if (isset($input['quiet_hours']) && is_array($input['quiet_hours'])) {
            $base['quiet_hours'] = array_replace($base['quiet_hours'], array_intersect_key($input['quiet_hours'], $base['quiet_hours']));
            $base['quiet_hours']['enabled'] = (bool) $base['quiet_hours']['enabled'];
            $base['quiet_hours']['allow_critical'] = (bool) $base['quiet_hours']['allow_critical'];
        }

        /** @var array{events: array<string, array{in_app: bool, email: bool, push: bool, sms: bool|null}>, quiet_hours: array{enabled: bool, from: string, to: string, allow_critical: bool}} */
        return $base;
    }

    /**
     * @return array<string, mixed>
     */
    private static function decode(mixed $value): array
    {
        if (is_string($value)) {
            $value = json_decode($value, true);
        }

        return is_array($value) ? $value : [];
    }
}
