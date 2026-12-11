<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Inbox;

use App\Actions\Inbox\RetryMessage;
use App\Actions\Inbox\SendMessage;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inbox\InboxRequest;
use App\Http\Requests\Inbox\SendMessageRequest;
use App\Models\Conversation;
use App\Models\Message;
use Illuminate\Http\RedirectResponse;

class MessageController extends Controller
{
    public function store(SendMessageRequest $r, Conversation $conversation, SendMessage $send): RedirectResponse
    {
        $send->handle($conversation, $r->user(), [
            'text' => $r->validated('text'),
            'client_message_id' => $r->validated('client_message_id'),
            'attachments' => $r->file('attachments', []),
        ]);

        return back();
    }

    public function retry(InboxRequest $r, Conversation $conversation, Message $message, RetryMessage $retry): RedirectResponse
    {
        abort_unless($message->conversation_id === $conversation->id, 404);
        $retry->handle($message);

        return back();
    }
}
