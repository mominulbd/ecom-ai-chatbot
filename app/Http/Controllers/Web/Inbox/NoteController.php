<?php

declare(strict_types=1);

namespace App\Http\Controllers\Web\Inbox;

use App\Actions\Inbox\ManageNotes;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inbox\NoteRequest;
use App\Models\Conversation;
use App\Models\Note;
use Illuminate\Http\RedirectResponse;

class NoteController extends Controller
{
    public function store(NoteRequest $r, Conversation $conversation, ManageNotes $notes): RedirectResponse
    {
        $notes->create($conversation, $r->user(), $r->validated('body'));

        return back()->with('toast', __('inbox.toast.note_added'));
    }

    public function update(NoteRequest $r, Conversation $conversation, Note $note, ManageNotes $notes): RedirectResponse
    {
        abort_unless($note->conversation_id === $conversation->id, 404);
        $notes->update($note, $r->validated('body'));

        return back();
    }

    public function destroy(NoteRequest $r, Conversation $conversation, Note $note, ManageNotes $notes): RedirectResponse
    {
        abort_unless($note->conversation_id === $conversation->id, 404);
        $notes->delete($note);

        return back();
    }
}
