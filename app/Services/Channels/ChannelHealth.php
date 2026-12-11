<?php

declare(strict_types=1);

namespace App\Services\Channels;

use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Models\Channel;

/**
 * Health summary of a channel, derived from `status` and the `health` jsonb written by the hourly check
 * (App\Actions\Channels\CheckChannelHealth).
 *
 * Stored `health`: {checked_at, issue: ?string, missing_scopes: string[], checks: [{key, status, value?}]}
 * Check keys: token, webhook, message_access (Instagram), payment_method + quality (WhatsApp), permissions.
 */
final class ChannelHealth
{
    public const string HEALTHY = 'healthy';

    public const string WARNING = 'warning';

    public const string BROKEN = 'broken';

    public const string DISCONNECTED = 'disconnected';

    /**
     * @return array{state: string, issue: ?string, checked_at: ?string, missing_scopes: list<string>, checks: list<array{key: string, status: string, value?: mixed}>}
     */
    public static function summary(Channel $channel): array
    {
        $h = (array) ($channel->health ?? []);
        $checks = [];
        foreach ((array) ($h['checks'] ?? []) as $c) {
            if (! is_array($c) || ! is_string($c['key'] ?? null) || ! is_string($c['status'] ?? null)) {
                continue;
            }
            $check = ['key' => $c['key'], 'status' => $c['status']];
            if (array_key_exists('value', $c)) {
                $check['value'] = $c['value'];
            }
            $checks[] = $check;
        }
        if ($checks === []) {
            $checks = self::defaultChecks($channel);
        }

        $live = $channel->disconnected_at === null && $channel->status !== ChannelStatus::Disconnected;
        if ($live && in_array($channel->status, [ChannelStatus::NeedsReauth, ChannelStatus::Error], true)) {
            $checks = array_map(static fn ($c) => $c['key'] === 'token' ? ['key' => 'token', 'status' => 'fail'] : $c, $checks);
        }
        $statuses = array_column($checks, 'status');

        $state = match (true) {
            ! $live => self::DISCONNECTED,
            $channel->status !== ChannelStatus::Active, in_array('fail', $statuses, true) => self::BROKEN,
            in_array('warn', $statuses, true) => self::WARNING,
            default => self::HEALTHY,
        };

        return [
            'state' => $state,
            'issue' => is_string($h['issue'] ?? null) ? $h['issue'] : ($channel->status === ChannelStatus::NeedsReauth ? 'token_invalid' : null),
            'checked_at' => is_string($h['checked_at'] ?? null) ? $h['checked_at'] : null,
            'missing_scopes' => array_values(array_filter((array) ($h['missing_scopes'] ?? []), 'is_string')),
            'checks' => $checks,
        ];
    }

    /**
     * @return list<array{key: string, status: string, value?: mixed}>
     */
    public static function defaultChecks(Channel $channel): array
    {
        $ok = $channel->status === ChannelStatus::Active;
        $checks = [
            ['key' => 'token', 'status' => $ok ? 'ok' : 'fail'],
            ['key' => 'webhook', 'status' => $channel->webhook_subscribed ? 'ok' : 'warn'],
        ];
        if ($channel->type === ChannelType::Whatsapp && ($q = $channel->settings['quality_rating'] ?? null)) {
            $checks[] = ['key' => 'quality', 'status' => $q === 'RED' ? 'fail' : ($q === 'YELLOW' ? 'warn' : 'ok'), 'value' => $q];
        }

        return $checks;
    }
}
