<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Actions\Inbox\BroadcastConversation;
use App\Actions\Inbox\Realtime;
use App\Enums\ConversationStatus;
use App\Enums\DeliveryStatus;
use App\Enums\MessageDirection;
use App\Enums\PlaybookKey;
use App\Enums\SenderType;
use App\Events\Inbox\MessageCreated;
use App\Models\AiSetting;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\Playbook;
use App\Models\PlaybookRun;
use App\Services\Ai\Engine\PlaybookConfig;
use App\Services\Ai\Engine\Templates;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Message playbooks for an inbound customer message (L1: the welcome playbook). Called by GenerateAiReply before
 * the AI turn. The welcome goes out once per contact identity, on its first-ever message, as an AI message with
 * origin `playbook`. Logged in playbook_runs.
 *
 * @return array{sent: bool, ai_continues: bool}
 */
final class RunPlaybooksForMessage
{
    /**
     * @return array{sent: bool, ai_continues: bool}
     */
    public function handle(Message $inbound): array
    {
        $none = ['sent' => false, 'ai_continues' => true];

        $pb = Playbook::query()->where('key', PlaybookKey::Welcome->value)->first();
        if ($pb === null || ! $pb->enabled) {
            return $none;
        }
        $cfg = PlaybookConfig::normalize(PlaybookKey::Welcome, $pb->config);
        if ($cfg['message'] === '') {
            return $none;
        }

        $c = Conversation::query()->with('contact')->find($inbound->conversation_id);
        if ($c === null || $c->status === ConversationStatus::Closed || ! in_array($c->channel_type->value, $cfg['channels'], true)) {
            return $none;
        }

        // First-ever message from this contact identity.
        $earlier = Message::query()
            ->whereIn('conversation_id', Conversation::query()->select('id')->where('contact_identity_id', $c->contact_identity_id))
            ->where('direction', MessageDirection::Inbound->value)
            ->where('id', '!=', $inbound->id)
            ->where('sent_at', '<', $inbound->sent_at)
            ->exists();
        if ($earlier) {
            return $none;
        }

        $dedupe = 'welcome:'.$c->contact_identity_id;
        if (PlaybookRun::query()->where('dedupe_key', $dedupe)->exists()) {
            return $none;
        }

        try {
            $message = DB::transaction(function () use ($c, $cfg, $dedupe): Message {
                $run = PlaybookRun::query()->create([
                    'playbook_key' => PlaybookKey::Welcome,
                    'dedupe_key' => $dedupe,
                    'status' => 'pending',
                    'conversation_id' => $c->id,
                ]);

                $business = AiSetting::query()->value('business_name');
                $text = Templates::render($cfg['message'], $c->contact?->display_name, $business);
                $content = $cfg['quick_replies'] !== [] ? ['type' => 'text', 'text' => $text, 'quick_replies' => $cfg['quick_replies']] : ['type' => 'text', 'text' => $text];

                $m = Message::query()->create([
                    'conversation_id' => $c->id,
                    'channel_id' => $c->channel_id,
                    'direction' => MessageDirection::Outbound,
                    'sender_type' => SenderType::Ai,
                    'origin' => 'playbook',
                    'content' => $content,
                    'text' => $text,
                    'delivery_status' => DeliveryStatus::Queued,
                    'idempotency_key' => 'playbook:'.$dedupe,
                    'sent_at' => now(),
                ]);
                $c->forceFill([
                    'last_message_at' => $m->sent_at,
                    'last_message_preview' => Str::limit($text, 140),
                    'last_message_direction' => MessageDirection::Outbound,
                ])->save();
                $run->forceFill(['status' => 'done', 'finished_at' => now()])->save();

                Realtime::dispatch(new MessageCreated($m));
                BroadcastConversation::updated($c);

                return $m;
            });
        } catch (UniqueConstraintViolationException) {
            return $none; // already welcomed
        }

        PersistAiTurn::dispatchOutbound($message);

        return ['sent' => true, 'ai_continues' => $cfg['ai_continues']];
    }
}
