<?php

declare(strict_types=1);

namespace App\Http\Requests\Inbox;

use App\Actions\Inbox\ConversationQuery;
use Illuminate\Validation\Rule;

class ListConversationsRequest extends InboxRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            ...$this->pageRules(),
            'view' => ['sometimes', Rule::in(ConversationQuery::VIEWS)],
            'status' => ['sometimes', 'nullable', Rule::in(['open', 'pending', 'closed'])],
            'channel' => ['sometimes', 'nullable', Rule::in(['messenger', 'instagram', 'whatsapp'])],
            'channel_id' => ['sometimes', 'nullable', 'uuid'],
            'assignee_id' => ['sometimes', 'nullable', 'string', 'max:64'],
            'ai_mode' => ['sometimes', 'nullable', Rule::in(['ai', 'human'])],
            'tag_id' => ['sometimes', 'nullable', 'uuid'],
            'unread' => ['sometimes', 'nullable', 'boolean'],
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'sort' => ['sometimes', Rule::in(['recent', 'waiting'])],
            'c' => ['sometimes', 'nullable', 'uuid'],
        ];
    }
}
