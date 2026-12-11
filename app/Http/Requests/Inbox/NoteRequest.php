<?php

declare(strict_types=1);

namespace App\Http\Requests\Inbox;

use App\Models\Note;

/**
 * Create (any member), update (author only), delete (author or owner/admin).
 */
class NoteRequest extends InboxRequest
{
    public function authorize(): bool
    {
        if (! parent::authorize()) {
            return false;
        }
        $note = $this->route('note');
        if (! $note instanceof Note) {
            return true;
        }
        $isAuthor = $note->author_user_id === $this->user()?->id;

        return $this->isMethod('DELETE') ? ($isAuthor || $this->isManager()) : $isAuthor;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return $this->isMethod('DELETE') ? [] : ['body' => ['required', 'string', 'max:4000']];
    }
}
