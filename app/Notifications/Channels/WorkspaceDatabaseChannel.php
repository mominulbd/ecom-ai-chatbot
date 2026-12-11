<?php

declare(strict_types=1);

namespace App\Notifications\Channels;

use Illuminate\Notifications\Channels\DatabaseChannel;
use Illuminate\Notifications\Notification;

/**
 * Database channel that also fills the `notifications.workspace_id` column from `data.workspace_id`,
 * so the notification centre can scope notifications to the current workspace.
 */
final class WorkspaceDatabaseChannel extends DatabaseChannel
{
    /**
     * @param  mixed  $notifiable
     * @return array<string, mixed>
     */
    protected function buildPayload($notifiable, Notification $notification): array
    {
        $payload = parent::buildPayload($notifiable, $notification);
        $payload['workspace_id'] = $payload['data']['workspace_id'] ?? null;

        return $payload;
    }
}
