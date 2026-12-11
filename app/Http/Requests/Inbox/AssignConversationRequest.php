<?php

declare(strict_types=1);

namespace App\Http\Requests\Inbox;

use App\Models\Conversation;

/**
 * Owner/admin may assign anyone; agents may only assign to themselves or release their own conversation.
 */
class AssignConversationRequest extends InboxRequest
{
    public function authorize(): bool
    {
        if (! parent::authorize()) {
            return false;
        }
        if ($this->isManager()) {
            return true;
        }

        $me = (string) $this->user()?->id;
        $target = $this->input('assignee_id');
        $conversation = $this->route('conversation');

        return $target === $me || ($target === null && $conversation instanceof Conversation && $conversation->assignee_user_id === $me);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return ['assignee_id' => ['present', 'nullable', 'uuid']];
    }
}
