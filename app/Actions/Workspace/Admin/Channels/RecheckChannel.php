<?php

declare(strict_types=1);

namespace App\Actions\Workspace\Admin\Channels;

use App\Actions\Channels\CheckChannelHealth;
use App\Enums\ActorType;
use App\Models\Channel;
use App\Support\Audit;

/**
 * Admin console · "Re-check now": runs the live channel health check (CheckChannelHealth) synchronously for one
 * connection, exactly like the hourly `channels:health` run (including the automatic webhook re-subscribe).
 */
final class RecheckChannel
{
    public function __construct(private readonly CheckChannelHealth $check) {}

    /**
     * @return array<string, mixed> the stored health
     */
    public function handle(Channel $channel): array
    {
        $before = $channel->status->value;
        $health = $this->check->handle($channel);
        $channel->refresh();

        Audit::record('admin.channel_rechecked', $channel, [
            'type' => $channel->type->value,
            'from' => $before,
            'to' => $channel->status->value,
            'issue' => $health['issue'] ?? null,
        ], actor: ActorType::PlatformAdmin, workspaceId: (string) $channel->workspace_id);

        return $health;
    }
}
