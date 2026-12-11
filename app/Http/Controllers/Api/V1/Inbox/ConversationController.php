<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Inbox;

use App\Actions\Inbox\AssignConversation;
use App\Actions\Inbox\ConversationContext;
use App\Actions\Inbox\ConversationQuery;
use App\Actions\Inbox\GiveBackToAi;
use App\Actions\Inbox\InboxCounts;
use App\Actions\Inbox\MarkConversationRead;
use App\Actions\Inbox\SuggestReplyForConversation;
use App\Actions\Inbox\SyncConversationTags;
use App\Actions\Inbox\TakeOverConversation;
use App\Actions\Inbox\UpdateConversationStatus;
use App\Enums\ConversationStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inbox\AssignConversationRequest;
use App\Http\Requests\Inbox\InboxRequest;
use App\Http\Requests\Inbox\ListConversationsRequest;
use App\Http\Requests\Inbox\SyncTagsRequest;
use App\Http\Requests\Inbox\TakeOverRequest;
use App\Http\Requests\Inbox\UpdateConversationStatusRequest;
use App\Http\Resources\Inbox\ConversationResource;
use App\Models\Conversation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Unified inbox conversations (Messenger, Instagram DM, WhatsApp).
 *
 * Realtime (Reverb, Pusher protocol; authorise private channels at POST /api/v1/broadcasting/auth):
 * - `private-workspace.{workspaceId}`: `conversation.created`, `conversation.updated` (ConversationResource),
 *   `message.created`, `message.updated` (MessageResource), `comment.updated` (CommentResource).
 * - `private-conversation.{conversationId}`: `message.created`, `message.updated`, `conversation.updated`,
 *   `note.created` (NoteResource, also sent on edit), `note.deleted` ({id, conversation_id}); client whispers
 *   `typing` ({user_id, name}) for agent collision hints.
 *
 * @tags Inbox
 */
class ConversationController extends Controller
{
    /**
     * List conversations.
     *
     * Cursor-paginated (default 30, max 100), newest activity first (`sort=waiting`: longest waiting first).
     * `view`: all (not resolved) | mine | unassigned | needs_human | ai | pending | resolved.
     */
    public function index(ListConversationsRequest $r, ConversationQuery $query): AnonymousResourceCollection
    {
        $filters = $r->safe()->except(['cursor', 'per_page', 'c']);

        return ConversationResource::collection($query->handle($r->user(), $filters)->cursorPaginate(min((int) $r->query('per_page', 30), 100)));
    }

    /**
     * Inbox counts.
     *
     * Badge counts for the views (`all`, `mine`, `unassigned`, `needs_human`, `ai`, `pending`, `resolved`,
     * `unread`), per channel, and unreplied `comments`.
     *
     * @return array{data: array<string, mixed>}
     */
    public function counts(InboxRequest $r, InboxCounts $counts): array
    {
        return ['data' => $counts->handle($r->user())];
    }

    /**
     * Show a conversation.
     *
     * Includes the 24 h `window`, handoff reason/summary, assignee and tags. Messages: GET …/messages.
     */
    public function show(InboxRequest $r, Conversation $conversation, ConversationContext $ctx): JsonResponse
    {
        return response()->json(['data' => [
            ...$ctx->conversation($conversation, $r),
            'templates' => $ctx->templates($conversation),
        ]]);
    }

    /**
     * Mark as read.
     */
    public function read(InboxRequest $r, Conversation $conversation, MarkConversationRead $action): ConversationResource
    {
        return ConversationResource::make($action->handle($conversation)->loadMissing(ConversationResource::RELATIONS));
    }

    /**
     * Take over from the AI.
     *
     * Pauses the AI for this thread (`ai_mode = human`) and assigns it to you (`assign_to_me`, default true).
     */
    public function takeover(TakeOverRequest $r, Conversation $conversation, TakeOverConversation $action): ConversationResource
    {
        return ConversationResource::make($action->handle($conversation, $r->user(), $r->boolean('assign_to_me', true)));
    }

    /**
     * Give back to the AI.
     *
     * `reply_now=true` lets the AI answer the waiting customer message immediately (inside the 24 h window).
     */
    public function giveBack(TakeOverRequest $r, Conversation $conversation, GiveBackToAi $action): ConversationResource
    {
        return ConversationResource::make($action->handle($conversation, $r->user(), $r->boolean('reply_now')));
    }

    /**
     * Assign or unassign.
     *
     * `assignee_id` null unassigns. Agents may only assign to themselves or release their own conversation.
     */
    public function assign(AssignConversationRequest $r, Conversation $conversation, AssignConversation $action): ConversationResource
    {
        return ConversationResource::make($action->handle($conversation, $r->user(), $r->validated('assignee_id')));
    }

    /**
     * Change status (resolve / reopen / pending).
     *
     * Reopening fails with 409 `CONFLICT` when the customer already has another open thread on that channel.
     */
    public function status(UpdateConversationStatusRequest $r, Conversation $conversation, UpdateConversationStatus $action): ConversationResource
    {
        return ConversationResource::make($action->handle($conversation, $r->user(), ConversationStatus::from($r->validated('status'))));
    }

    /**
     * Replace the conversation's tags.
     */
    public function tags(SyncTagsRequest $r, Conversation $conversation, SyncConversationTags $action): ConversationResource
    {
        return ConversationResource::make($action->handle($conversation, $r->validated('tag_ids')));
    }

    /**
     * AI suggested reply.
     *
     * Draft for the composer; nothing is sent. 503 `AI_UNAVAILABLE` when no AI provider answers.
     *
     * @return array{data: array{text: string}}
     */
    public function suggest(InboxRequest $r, Conversation $conversation, SuggestReplyForConversation $action): array
    {
        return ['data' => ['text' => $action->handle($conversation)]];
    }
}
