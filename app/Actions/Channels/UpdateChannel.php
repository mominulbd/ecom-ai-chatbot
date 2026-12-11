<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Models\Channel;
use App\Support\Audit;

/**
 * Per-channel settings from the manage sheet: AI on/off for this channel, display name.
 */
final class UpdateChannel
{
    /**
     * @param  array{ai_enabled?: bool, name?: string}  $data
     */
    public function handle(Channel $channel, array $data): Channel
    {
        $channel->fill(array_intersect_key($data, array_flip(['ai_enabled', 'name'])));
        if ($channel->isDirty()) {
            $changes = $channel->getDirty();
            $channel->save();
            Audit::record('channel.updated', $channel, ['changes' => array_keys($changes)]);
        }

        return $channel;
    }
}
