<?php

declare(strict_types=1);

namespace App\Http\Requests\Inbox;

use Illuminate\Validation\Rule;

class ListCommentsRequest extends InboxRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            ...$this->pageRules(),
            'status' => ['sometimes', Rule::in(['all', 'unreplied', 'replied', 'ai_replied', 'hidden', 'failed'])],
            'channel' => ['sometimes', 'nullable', Rule::in(['fb_comments', 'instagram'])],
            'channel_id' => ['sometimes', 'nullable', 'uuid'],
            'post' => ['sometimes', 'nullable', 'string', 'max:191'],
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'post_q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'comment' => ['sometimes', 'nullable', 'uuid'],
        ];
    }
}
