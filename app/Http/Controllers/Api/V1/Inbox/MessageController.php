<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Inbox;

use App\Actions\Inbox\RetryMessage;
use App\Actions\Inbox\SendMessage;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inbox\InboxRequest;
use App\Http\Requests\Inbox\SendMessageRequest;
use App\Http\Resources\Inbox\MessageResource;
use App\Models\Conversation;
use App\Models\Message;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Thread messages.
 *
 * @tags Inbox
 */
class MessageController extends Controller
{
    /**
     * List messages (history).
     *
     * Newest first; follow `meta.next_cursor` to page backwards through older history (default 30, max 100).
     */
    public function index(InboxRequest $r, Conversation $conversation): AnonymousResourceCollection
    {
        $r->validate(['per_page' => ['sometimes', 'integer', 'min:1', 'max:100']]);

        return MessageResource::collection(
            $conversation->messages()->with('sender')->orderByDesc('sent_at')->orderByDesc('id')
                ->cursorPaginate(min((int) $r->query('per_page', 30), 100)),
        );
    }

    /**
     * Send a message (agent reply).
     *
     * Multipart when sending `attachments[]`. Send a client-generated `client_message_id` (UUID) so retries are
     * idempotent. Replying pauses the AI for this thread (takeover) and assigns it to you when unassigned.
     * 409 `CHANNEL_WINDOW_CLOSED` outside the 24 h window (WhatsApp: send an approved template instead).
     * The message is returned with `delivery_status = queued`; `message.updated` follows on the conversation channel.
     */
    public function store(SendMessageRequest $r, Conversation $conversation, SendMessage $send): JsonResponse
    {
        $message = $send->handle($conversation, $r->user(), [
            'text' => $r->validated('text'),
            'client_message_id' => $r->validated('client_message_id'),
            'attachments' => $r->file('attachments', []),
        ]);

        return MessageResource::make($message)->response()->setStatusCode(201);
    }

    /**
     * Retry a failed message.
     */
    public function retry(InboxRequest $r, Conversation $conversation, Message $message, RetryMessage $retry): MessageResource
    {
        abort_unless($message->conversation_id === $conversation->id, 404);

        return MessageResource::make($retry->handle($message));
    }
}
