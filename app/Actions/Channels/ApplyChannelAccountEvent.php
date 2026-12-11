<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Models\Channel;
use App\Services\Meta\WhatsappTemplates;

/**
 * Account-level webhooks: WhatsApp quality / display-name / account updates, partner removal; Messenger
 * handover and opt-ins are only recorded on the channel row.
 */
final class ApplyChannelAccountEvent
{
    public function __construct(private readonly ChannelStatusUpdater $status) {}

    /**
     * @param  array<string, mixed>  $value
     */
    public function handle(Channel $channel, string $event, array $value): void
    {
        $settings = (array) ($channel->settings ?? []);

        switch ($event) {
            case 'wa_quality_update':
                $quality = WhatsappTemplates::normalizeQuality($value['current_limit'] ?? null) !== 'UNKNOWN'
                    ? WhatsappTemplates::normalizeQuality($value['current_limit'] ?? null)
                    : self::qualityFromEvent((string) ($value['event'] ?? ''));
                $settings['quality_rating'] = $quality ?? ($settings['quality_rating'] ?? 'UNKNOWN');
                if (! empty($value['current_limit'])) {
                    $settings['messaging_tier'] = (string) $value['current_limit'];
                }
                $health = (array) ($channel->health ?? []);
                $checks = array_values(array_filter((array) ($health['checks'] ?? []), static fn ($c) => ($c['key'] ?? null) !== 'quality'));
                $q = $settings['quality_rating'];
                $checks[] = ['key' => 'quality', 'status' => $q === 'RED' ? 'fail' : ($q === 'YELLOW' ? 'warn' : 'ok'), 'value' => $q];
                $health['checks'] = $checks;
                $this->status->recordHealth($channel, $health, null, ['settings' => $settings]);
                break;
            case 'wa_name_update':
                $settings['name_status'] = (string) ($value['decision'] ?? $value['event'] ?? '');
                if (! empty($value['requested_verified_name']) && ($value['decision'] ?? null) === 'APPROVED') {
                    $settings['verified_name'] = (string) $value['requested_verified_name'];
                }
                $channel->forceFill(['settings' => $settings])->save();
                break;
            case 'wa_partner_removed':
                $this->status->needsReauth($channel, 'app_removed', 'The business removed this app from its WhatsApp account', true);
                break;
            case 'wa_account_update':
                if (in_array($value['event'] ?? null, ['DISABLED_UPDATE', 'ACCOUNT_VIOLATION', 'ACCOUNT_RESTRICTION'], true)) {
                    $this->status->recordError($channel, 'WhatsApp account: '.$value['event']);
                }
                break;
            default:
                // messaging_handover / optin / coexistence state sync: nothing to change yet.
                break;
        }
    }

    private static function qualityFromEvent(string $event): ?string
    {
        return match ($event) {
            'FLAGGED', 'DOWNGRADE' => 'RED',
            'UNFLAGGED', 'UPGRADE' => 'GREEN',
            default => null,
        };
    }
}
