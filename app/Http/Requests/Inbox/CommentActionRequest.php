<?php

declare(strict_types=1);

namespace App\Http\Requests\Inbox;

/**
 * Reply (`text`, `private`) or hide (`hidden`) a comment.
 */
class CommentActionRequest extends InboxRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        if ($this->routeIs('*.hide')) {
            return ['hidden' => ['required', 'boolean']];
        }
        if ($this->routeIs('*.suggest')) {
            return [];
        }

        return ['text' => ['required', 'string', 'max:2000'], 'private' => ['sometimes', 'boolean']];
    }
}
