<?php

declare(strict_types=1);

namespace App\Actions\TikTok;

use App\Models\Channel;
use App\Support\Audit;

/**
 * Per-account TikTok settings (channels.settings):
 * - comment_reply_mode: auto (AI posts public replies) | draft (AI suggests in the Comments view) | off
 * - notify_dm_available: notify the workspace when TikTok DMs are approved ("DM চালু হলে আমাকে জানান")
 * channels.ai_enabled mirrors comment_reply_mode !== off.
 */
final class UpdateTikTokSettings
{
    public const array REPLY_MODES = ['auto', 'draft', 'off'];

    /**
     * @param  array{comment_reply_mode?: string, notify_dm_available?: bool}  $data
     */
    public function handle(Channel $channel, array $data): Channel
    {
        $settings = (array) ($channel->settings ?? []);
        $before = array_intersect_key($settings, $data);

        foreach (['comment_reply_mode', 'notify_dm_available'] as $key) {
            if (array_key_exists($key, $data)) {
                $settings[$key] = $data[$key];
            }
        }

        $channel->forceFill([
            'settings' => $settings,
            'ai_enabled' => ($settings['comment_reply_mode'] ?? 'draft') !== 'off',
        ])->save();

        Audit::record('tiktok.settings_updated', $channel, ['from' => $before, 'to' => array_intersect_key($settings, $data)]);

        return $channel;
    }
}
