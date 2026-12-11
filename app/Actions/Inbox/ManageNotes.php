<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Events\Inbox\NoteCreated;
use App\Events\Inbox\NoteDeleted;
use App\Models\Conversation;
use App\Models\Note;
use App\Models\User;

/**
 * Internal notes (agents only, never sent). Authors edit their own; authors or owner/admin delete
 * (checked in the requests).
 */
final class ManageNotes
{
    public function create(Conversation $c, User $actor, string $body): Note
    {
        $note = Note::query()->create(['conversation_id' => $c->id, 'author_user_id' => $actor->id, 'body' => $body]);
        Realtime::dispatch(new NoteCreated($note->load('author')));

        return $note;
    }

    public function update(Note $note, string $body): Note
    {
        $note->update(['body' => $body]);
        Realtime::dispatch(new NoteCreated($note->load('author')));

        return $note;
    }

    public function delete(Note $note): void
    {
        $note->delete();
        Realtime::dispatch(new NoteDeleted($note));
    }
}
