<?php

declare(strict_types=1);

namespace App\Services\Ai;

use App\Enums\AiProvider;
use App\Models\AiUsageEvent;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

/**
 * Writes one `ai_usage_events` row per provider attempt and bumps the daily `usage_counters`
 * (ai_replies, llm_cost_usd_micros) for the workspace. Never throws: metering must not break replies.
 */
class UsageRecorder
{
    public function record(
        string $operation,
        string $purpose,
        AiProvider $provider,
        string $model,
        AiUsage $usage,
        int $costUsdMicros,
        int $latencyMs,
        ?AiCallContext $context,
        ?Throwable $error = null,
    ): void {
        $workspaceId = $context->workspaceId ?? CurrentWorkspace::id();
        $isReply = $error === null && ($context->isReply ?? false);

        try {
            AiUsageEvent::query()->create([
                'workspace_id' => $workspaceId,
                'conversation_id' => $context?->conversationId,
                'message_id' => $context?->messageId,
                'purpose' => $purpose,
                'operation' => $operation,
                'provider' => $provider->value,
                'model' => $model,
                'input_tokens' => $usage->inputTokens,
                'output_tokens' => $usage->outputTokens,
                'cached_input_tokens' => $usage->cachedInputTokens,
                'audio_seconds' => $usage->audioSeconds,
                'cost_usd_micros' => $costUsdMicros,
                'latency_ms' => $latencyMs,
                'success' => $error === null,
                'error' => $error === null ? null : Str::limit($error::class.': '.$error->getMessage(), 1000),
                'is_reply' => $isReply,
            ]);

            if ($workspaceId !== null) {
                $this->bump($workspaceId, 'llm_cost_usd_micros', $costUsdMicros);
                if ($isReply) {
                    $this->bump($workspaceId, 'ai_replies', 1);
                }
            }
        } catch (Throwable $e) {
            report($e);
        }
    }

    private function bump(string $workspaceId, string $metric, int $value): void
    {
        if ($value === 0) {
            return;
        }

        DB::statement(
            'INSERT INTO usage_counters (id, workspace_id, day, metric, value, updated_at) VALUES (?, ?, ?, ?, ?, now())
             ON CONFLICT (workspace_id, day, metric) DO UPDATE SET value = usage_counters.value + EXCLUDED.value, updated_at = now()',
            [(string) Str::uuid7(), $workspaceId, now('Asia/Dhaka')->toDateString(), $metric, $value],
        );
    }
}
