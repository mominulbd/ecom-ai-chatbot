<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Inbox;

use App\Actions\Inbox\ManageNotes;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inbox\InboxRequest;
use App\Http\Requests\Inbox\NoteRequest;
use App\Http\Resources\Inbox\NoteResource;
use App\Models\Conversation;
use App\Models\Note;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

/**
 * Internal notes on a conversation (team only, never sent to the customer).
 *
 * @tags Inbox
 */
class NoteController extends Controller
{
    /**
     * List notes (oldest first).
     */
    public function index(InboxRequest $r, Conversation $conversation): AnonymousResourceCollection
    {
        return NoteResource::collection($conversation->notes()->with('author')->oldest()->get());
    }

    /**
     * Add a note.
     */
    public function store(NoteRequest $r, Conversation $conversation, ManageNotes $notes): JsonResponse
    {
        return NoteResource::make($notes->create($conversation, $r->user(), $r->validated('body')))->response()->setStatusCode(201);
    }

    /**
     * Edit a note (author only).
     */
    public function update(NoteRequest $r, Conversation $conversation, Note $note, ManageNotes $notes): NoteResource
    {
        abort_unless($note->conversation_id === $conversation->id, 404);

        return NoteResource::make($notes->update($note, $r->validated('body'))->load('author'));
    }

    /**
     * Delete a note (author, owner or admin).
     */
    public function destroy(NoteRequest $r, Conversation $conversation, Note $note, ManageNotes $notes): Response
    {
        abort_unless($note->conversation_id === $conversation->id, 404);
        $notes->delete($note);

        return response()->noContent();
    }
}
