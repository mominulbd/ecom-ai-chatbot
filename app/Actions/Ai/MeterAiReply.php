<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Models\AiUsageEvent;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Counts one customer-facing AI reply (the metering unit): flags the turn's last successful reply generation in
 * ai_usage_events as `is_reply` and bumps the daily `ai_replies` counter. Regenerations and summaries are never
 * counted as replies.
 */
final class MeterAiReply
{
    public function handle(string $conversationId, ?string $triggerMessageId): void
    {
        $workspaceId = CurrentWorkspace::id();
        if ($workspaceId === null) {
            return;
        }

        $event = AiUsageEvent::query()
            ->forWorkspace($workspaceId)
            ->where('conversation_id', $conversationId)
            ->when($triggerMessageId, fn ($q) => $q->where('message_id', $triggerMessageId))
            ->whereIn('purpose', ['reply', 'comment'])
            ->where('success', true)
            ->latest('created_at')
            ->first();
        $event?->forceFill(['is_reply' => true])->save();

        DB::statement(
            'INSERT INTO usage_counters (id, workspace_id, day, metric, value, updated_at) VALUES (?, ?, ?, ?, 1, now())
             ON CONFLICT (workspace_id, day, metric) DO UPDATE SET value = usage_counters.value + 1, updated_at = now()',
            [(string) Str::uuid7(), $workspaceId, now('Asia/Dhaka')->toDateString(), 'ai_replies'],
        );
    }
}
