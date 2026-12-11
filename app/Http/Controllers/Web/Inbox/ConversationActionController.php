<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Inbox;

use App\Actions\Inbox\AssignConversation;
use App\Actions\Inbox\ConversationContext;
use App\Actions\Inbox\GiveBackToAi;
use App\Actions\Inbox\MarkConversationRead;
use App\Actions\Inbox\SuggestReplyForConversation;
use App\Actions\Inbox\SyncConversationTags;
use App\Actions\Inbox\TakeOverConversation;
use App\Actions\Inbox\UpdateConversationStatus;
use App\Enums\ConversationStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inbox\AssignConversationRequest;
use App\Http\Requests\Inbox\InboxRequest;
use App\Http\Requests\Inbox\SyncTagsRequest;
use App\Http\Requests\Inbox\TakeOverRequest;
use App\Http\Requests\Inbox\UpdateConversationStatusRequest;
use App\Http\Resources\Inbox\MessageResource;
use App\Models\Conversation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Inbox thread actions (Inertia: redirect back with a toast). JSON helpers: older messages, AI suggest.
 */
class ConversationActionController extends Controller
{
    public function takeover(TakeOverRequest $r, Conversation $conversation, TakeOverConversation $action): RedirectResponse
    {
        $action->handle($conversation, $r->user(), $r->boolean('assign_to_me', true));

        return back()->with('toast', __('inbox.toast.taken_over'));
    }

    public function giveBack(TakeOverRequest $r, Conversation $conversation, GiveBackToAi $action): RedirectResponse
    {
        $action->handle($conversation, $r->user(), $r->boolean('reply_now'));

        return back()->with('toast', __('inbox.toast.given_back'));
    }

    public function assign(AssignConversationRequest $r, Conversation $conversation, AssignConversation $action): RedirectResponse
    {
        $action->handle($conversation, $r->user(), $r->validated('assignee_id'));

        return back()->with('toast', __('inbox.toast.assigned'));
    }

    public function status(UpdateConversationStatusRequest $r, Conversation $conversation, UpdateConversationStatus $action): RedirectResponse
    {
        $status = ConversationStatus::from($r->validated('status'));
        $action->handle($conversation, $r->user(), $status);

        return back()->with('toast', __($status === ConversationStatus::Closed ? 'inbox.toast.resolved' : 'inbox.toast.reopened'));
    }

    public function tags(SyncTagsRequest $r, Conversation $conversation, SyncConversationTags $action): RedirectResponse
    {
        $action->handle($conversation, $r->validated('tag_ids'));

        return back();
    }

    public function read(InboxRequest $r, Conversation $conversation, MarkConversationRead $action): RedirectResponse
    {
        $action->handle($conversation);

        return back();
    }

    /** Older thread history (JSON, newest first) for the web thread's "load older". */
    public function messages(Request $r, Conversation $conversation): JsonResponse
    {
        $page = $conversation->messages()->with('sender')->orderByDesc('sent_at')->orderByDesc('id')
            ->cursorPaginate(ConversationContext::THREAD_PAGE);

        return MessageResource::collection($page)->response();
    }

    /** Composer "AI suggest" (JSON `{text}`). */
    public function suggest(InboxRequest $r, Conversation $conversation, SuggestReplyForConversation $action): JsonResponse
    {
        return response()->json(['text' => $action->handle($conversation)]);
    }
}
