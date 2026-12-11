<?php

declare(strict_types=1);

namespace App\Actions\Ai;

use App\Actions\Inbox\BroadcastConversation;
use App\Actions\Inbox\Realtime;
use App\Enums\AiMode;
use App\Enums\DeliveryStatus;
use App\Enums\MessageDirection;
use App\Enums\SenderType;
use App\Events\Inbox\MessageCreated;
use App\Models\Conversation;
use App\Models\Message;
use App\Services\Ai\Engine\Templates;
use App\Support\Money;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

/**
 * Persists one live AI turn: the outbound AI message (status queued, idempotent per trigger message), an optional
 * draft COD order with a confirm-button message, metering, the handoff, realtime events, and finally hands the
 * message to CHANNELS (App\Jobs\Channels\SendOutboundMessage on 'outbound').
 *
 * Returns the outcome: replied | handed_off | replied_and_handed_off | skipped:<reason>.
 */
final class PersistAiTurn
{
    public function __construct(
        private readonly HandOffConversation $handoff,
        private readonly CreateAiDraftOrder $orders,
        private readonly MeterAiReply $meter,
    ) {}

    /**
     * @param  array<string, mixed>  $result  AgentEngine result
     */
    public function handle(Conversation $conversation, Message $trigger, array $result, string $origin = 'app'): string
    {
        $message = null;

        try {
            $outcome = DB::transaction(function () use ($conversation, $trigger, $result, $origin, &$message): string {
                /** @var Conversation $c */
                $c = Conversation::query()->whereKey($conversation->id)->lockForUpdate()->firstOrFail();
                // An agent may have taken over while the model was thinking.
                if ($c->ai_mode !== AiMode::Ai) {
                    return 'skipped:human_mode';
                }

                $outcome = 'no_reply';
                $reply = $result['reply'] ?? null;

                if ($reply !== null && (trim((string) $reply['text']) !== '' || $reply['products'] !== [])) {
                    $content = $this->content($c, $reply, $result, $result['status'] === 'reply' ? ($result['order_draft'] ?? null) : null);

                    $message = Message::query()->create([
                        'conversation_id' => $c->id,
                        'channel_id' => $c->channel_id,
                        'direction' => MessageDirection::Outbound,
                        'sender_type' => SenderType::Ai,
                        'origin' => $origin,
                        'content' => $content,
                        'text' => $reply['text'],
                        'delivery_status' => DeliveryStatus::Queued,
                        'idempotency_key' => 'ai:'.$trigger->id,
                        'reply_to_message_id' => $trigger->id,
                        'ai_meta' => $result['meta'],
                        'sent_at' => now(),
                    ]);

                    $c->forceFill([
                        'last_message_at' => $message->sent_at,
                        'last_message_preview' => Str::limit((string) preg_replace('/\s+/u', ' ', $reply['text']), 140),
                        'last_message_direction' => MessageDirection::Outbound,
                    ])->save();

                    if ($result['status'] === 'reply' && ! ($result['away'] ?? false)) {
                        $this->meter->handle($c->id, $trigger->id);
                    }

                    Realtime::dispatch(new MessageCreated($message));
                    $outcome = 'replied';
                }

                if (! empty($result['handoff'])) {
                    $this->handoff->handle($c, (string) $result['handoff']['reason'], $this->summaryText($result['handoff']));
                    $outcome = $outcome === 'replied' ? 'replied_and_handed_off' : 'handed_off';
                } elseif ($outcome === 'replied') {
                    BroadcastConversation::updated($c);
                }

                return $outcome;
            });
        } catch (UniqueConstraintViolationException) {
            return 'skipped:already_replied';
        }

        if ($message !== null) {
            self::dispatchOutbound($message);
        }

        return $outcome;
    }

    /** Hands a queued message to the CHANNELS send pipeline (no-op until that domain ships the job). */
    public static function dispatchOutbound(Message $m): void
    {
        $job = 'App\\Jobs\\Channels\\SendOutboundMessage';
        if (class_exists($job)) {
            dispatch(new $job((string) $m->id));
        }
    }

    /**
     * @param  array{text: string, quick_replies: list<array{title: string, payload: string}>, products: list<array<string, mixed>>}  $reply
     * @param  array<string, mixed>  $result
     * @param  array<string, mixed>|null  $draft
     * @return array<string, mixed>
     */
    private function content(Conversation $c, array $reply, array $result, ?array $draft): array
    {
        if ($draft !== null && ($draft['ready_for_confirmation'] ?? false)) {
            try {
                $order = $this->orders->handle($c, $draft);
                if (! ($draft['requires_human_approval'] ?? false)) {
                    $register = (string) ($result['debug']['register'] ?? 'bn');
                    $text = trim($reply['text']);
                    if (! str_contains($text, (string) $order->number)) {
                        $text .= "\n\n".Templates::get('order_confirm', $register, 'apni').' (#'.$order->number.', '.Money::format((int) $order->total_minor, $register === 'bn' ? 'bn' : 'en').')';
                    }

                    return [
                        'type' => 'order_confirmation',
                        'text' => $text,
                        'order_id' => (string) $order->id,
                        'order_number' => (int) $order->number,
                        'total_minor' => (int) $order->total_minor,
                        'confirmed' => false,
                    ];
                }
            } catch (Throwable $e) {
                // The reply still goes out; the order can be created by an agent from the chat.
                report($e);
            }
        }

        if ($reply['products'] !== []) {
            return ['type' => 'products', 'text' => $reply['text'] !== '' ? $reply['text'] : null, 'products' => array_slice($reply['products'], 0, 10)];
        }

        return $reply['quick_replies'] !== []
            ? ['type' => 'text', 'text' => $reply['text'], 'quick_replies' => $reply['quick_replies']]
            : ['type' => 'text', 'text' => $reply['text']];
    }

    /**
     * @param  array<string, mixed>  $handoff
     */
    private function summaryText(array $handoff): ?string
    {
        $summary = trim((string) ($handoff['summary'] ?? ''));
        if (filled($handoff['suggested_reply'] ?? null)) {
            $summary .= "\n\n".__('ai.handoff.suggested_reply').': '.$handoff['suggested_reply'];
        }

        return $summary !== '' ? $summary : null;
    }
}
