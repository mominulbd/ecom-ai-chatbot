<?php

declare(strict_types=1);

namespace App\Jobs\Ai;

use App\Actions\Ai\EnsureAiSettings;
use App\Actions\Ai\PersistAiTurn;
use App\Actions\Ai\RunPlaybooksForMessage;
use App\Enums\AiMode;
use App\Enums\ConversationStatus;
use App\Enums\MediaKind;
use App\Enums\MessageDirection;
use App\Enums\SenderType;
use App\Jobs\Concerns\InteractsWithWorkspace;
use App\Models\Conversation;
use App\Models\Message;
use App\Services\Ai\Engine\AgentEngine;
use App\Services\Ai\Engine\ConversationContext;
use App\Services\Billing\Entitlements;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Middleware\WithoutOverlapping;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * One AI turn for a conversation (research/09 §4.1), dispatched by CHANNELS RecordInboundMessage for every
 * customer message while the conversation is AI-active.
 *
 * - Debounce: the job waits `ai-engine.debounce_seconds`; when a newer customer message arrived meanwhile, this job
 *   stops and the newer message's job answers the whole burst once.
 * - Never runs two turns of one conversation at the same time (WithoutOverlapping per conversation).
 * - Respects the conversation AI status (human / paused), closed threads, the 24 h window, the workspace and channel
 *   AI switches, and a human reply that already answered the burst.
 * - Welcome playbook first (RunPlaybooksForMessage); untranscribed voice notes go to TranscribeVoiceNote first.
 * - Output: the AI message (sender_type ai) + SendOutboundMessage, or a handoff (with SummarizeConversation notes).
 */
final class GenerateAiReply implements ShouldQueue
{
    use InteractsWithWorkspace, Queueable;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [5, 20];

    public int $timeout = 180;

    public function __construct(public string $conversationId, public string $triggerMessageId, ?string $workspaceId = null)
    {
        $this->workspaceId = $workspaceId
            ?? CurrentWorkspace::id()
            ?? (string) DB::table('conversations')->where('id', $conversationId)->value('workspace_id');
        $this->onQueue('ai');
        $this->delay(now()->addSeconds(max(0, (int) config('ai-engine.debounce_seconds', 3))));
    }

    /**
     * @return list<object>
     */
    public function middleware(): array
    {
        return [
            ...$this->workspaceMiddleware(),
            (new WithoutOverlapping('ai-reply:'.$this->conversationId))->releaseAfter(5)->expireAfter(240),
        ];
    }

    public function handle(AgentEngine $engine, PersistAiTurn $persist, EnsureAiSettings $settings, RunPlaybooksForMessage $playbooks): string
    {
        $status = $this->run($engine, $persist, $settings, $playbooks);
        Log::debug('ai.reply', ['conversation_id' => $this->conversationId, 'status' => $status]);

        return $status;
    }

    private function run(AgentEngine $engine, PersistAiTurn $persist, EnsureAiSettings $settings, RunPlaybooksForMessage $playbooks): string
    {
        $c = Conversation::query()->with(['channel', 'contact'])->find($this->conversationId);
        if ($c === null) {
            return 'skipped:missing';
        }
        if ($c->status === ConversationStatus::Closed) {
            return 'skipped:closed';
        }
        if (! CurrentWorkspace::get()->isActive()) {
            return 'skipped:workspace_inactive';
        }

        // The latest customer message is the effective trigger (debounce: a newer message's job answers the burst).
        $lastInbound = Message::query()
            ->where('conversation_id', $c->id)
            ->where('direction', MessageDirection::Inbound->value)
            ->where('sender_type', SenderType::Customer->value)
            ->orderByDesc('sent_at')->orderByDesc('created_at')
            ->first();
        if ($lastInbound === null) {
            return 'skipped:no_customer_message';
        }
        if ($lastInbound->id !== $this->triggerMessageId) {
            $trigger = Message::query()->find($this->triggerMessageId);
            if ($trigger === null || $lastInbound->sent_at->gt($trigger->sent_at) || $lastInbound->created_at->gt($trigger->created_at)) {
                return 'skipped:superseded';
            }
        }

        // Welcome playbook (first message ever from this contact identity) runs even when the AI is paused.
        $welcome = $playbooks->handle($lastInbound);
        if ($welcome['sent'] && ! $welcome['ai_continues']) {
            return 'skipped:welcome_only';
        }

        if ($c->ai_mode !== AiMode::Ai) {
            return 'skipped:human_mode';
        }
        if (! $c->windowOpen()) {
            return 'skipped:window_closed';
        }

        $s = $settings->handle();
        if (! $s->enabled) {
            return 'skipped:ai_disabled';
        }
        $channelType = $c->channel_type->value;
        if ((($s->channels ?? [])[$channelType] ?? true) === false) {
            return 'skipped:channel_ai_disabled';
        }
        $channel = $c->channel;
        if ($channel === null || ! $channel->isLive() || ! $channel->ai_enabled) {
            return 'skipped:channel_unavailable';
        }

        $answeredByHuman = Message::query()
            ->where('conversation_id', $c->id)
            ->where('sender_type', SenderType::Agent->value)
            ->where('sent_at', '>', $lastInbound->sent_at)
            ->exists();
        if ($answeredByHuman) {
            return 'skipped:answered_by_human';
        }
        if (Message::query()->where('idempotency_key', 'ai:'.$lastInbound->id)->exists()) {
            return 'skipped:already_replied';
        }
        // Billing (additive): no AI quota left or the pass is in grace → human-only; inbound keeps working, loud alert sent.
        if (! app(Entitlements::class)->allowAiReply(CurrentWorkspace::get())) {
            return 'skipped:quota_exhausted';
        }

        // Voice note without a transcript: transcribe first (TranscribeVoiceNote triggers the reply again).
        if ($s->voice_notes_enabled && self::needsTranscript($lastInbound)) {
            TranscribeVoiceNote::dispatch($lastInbound->id, $this->workspaceId);

            return 'skipped:awaiting_transcript';
        }

        $ctx = ConversationContext::load($c);

        try {
            $result = $engine->run($s, [
                'history' => $ctx['history'],
                'channel' => $channelType,
                'conversation_id' => $c->id,
                'trigger_message_id' => $lastInbound->id,
                'contact' => $ctx['contact'],
                'summary' => $ctx['summary'],
                'is_first_ai_reply' => $ctx['is_first_ai_reply'],
                'mode' => 'live',
            ]);
        } catch (Throwable $e) {
            report($e);
            if ($this->attempts() < $this->tries) {
                throw $e;
            }
            // Out of retries: hand over rather than leave the customer unanswered.
            $result = [
                'status' => 'handoff', 'reply' => null, 'order_draft' => null, 'meta' => null, 'away' => false,
                'handoff' => ['reason' => 'ai_unavailable', 'detail' => null, 'summary' => '', 'suggested_reply' => null],
            ];
        }

        if ($result['status'] === 'skipped') {
            return 'skipped:'.$result['skip_reason'];
        }

        return $persist->handle($c, $lastInbound, $result);
    }

    public static function needsTranscript(Message $m): bool
    {
        $content = (array) $m->content;
        if (($content['type'] ?? null) !== 'media') {
            return false;
        }
        foreach ((array) ($content['attachments'] ?? []) as $a) {
            $a = (array) $a;
            if (($a['kind'] ?? null) === MediaKind::Audio->value && blank($a['transcript'] ?? null) && ! ($a['transcript_failed'] ?? false)) {
                return true;
            }
        }

        return false;
    }
}
